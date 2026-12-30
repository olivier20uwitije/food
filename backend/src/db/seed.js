const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { todayKigali, addDays } = require('../utils/dates');

const PASSWORD = {
  admin: 'Admin@12345',
  staff: 'Staff@12345',
  stockManager: 'Stock@12345',
  student: 'Student@12345',
};

async function upsertUser({ fullName, email, password, role, phone = null, status = 'active' }) {
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, phone, status)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE full_name=VALUES(full_name), role=VALUES(role), status=VALUES(status)`,
    [fullName, email, hash, role, phone, status]
  );
  const [[user]] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  return user.id;
}

async function upsertStudent({ fullName, email, phone, studentNumber, program, department, yearOfStudy }) {
  const id = await upsertUser({ fullName, email, password: PASSWORD.student, role: 'student', phone });
  await pool.query(
    `INSERT INTO student_profiles (user_id, student_number, program, department, year_of_study)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE student_number=VALUES(student_number), program=VALUES(program),
       department=VALUES(department), year_of_study=VALUES(year_of_study)`,
    [id, studentNumber, program, department, yearOfStudy]
  );
  return id;
}

async function upsertPackage({ name, description, mealScope, price, durationDays }) {
  await pool.query(
    `INSERT INTO meal_packages (name, description, meal_scope, price, duration_days, active)
     VALUES (?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE description=VALUES(description), meal_scope=VALUES(meal_scope),
       price=VALUES(price), duration_days=VALUES(duration_days), active=1`,
    [name, description, mealScope, price, durationDays]
  );
  const [[pkg]] = await pool.query('SELECT id FROM meal_packages WHERE name = ?', [name]);
  return pkg.id;
}

async function ensureSubscriptionAndPayment(studentId, packageId, adminId, { amount, reference, offsetDays = 10 }) {
  const [[existing]] = await pool.query(
    `SELECT id FROM subscriptions WHERE student_id = ? AND package_id = ? AND status = 'active' LIMIT 1`,
    [studentId, packageId]
  );
  if (existing) return existing.id;

  const [[pkg]] = await pool.query('SELECT duration_days FROM meal_packages WHERE id = ?', [packageId]);
  const start = addDays(todayKigali(), -offsetDays);
  const end = addDays(start, pkg.duration_days - 1);

  const [result] = await pool.query(
    `INSERT INTO subscriptions (student_id, package_id, start_date, end_date, status, created_by)
     VALUES (?, ?, ?, ?, 'active', ?)`,
    [studentId, packageId, start, end, adminId]
  );

  await pool.query(
    `INSERT INTO payments (student_id, package_id, amount, method, reference, status, paid_at, recorded_by)
     VALUES (?, ?, ?, 'mobile_money', ?, 'completed', NOW(), ?)
     ON DUPLICATE KEY UPDATE amount=VALUES(amount), status='completed'`,
    [studentId, packageId, amount, reference, adminId]
  );

  return result.insertId;
}

async function upsertCategory(name, description) {
  await pool.query(
    `INSERT INTO stock_categories (name, description) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE description = VALUES(description)`,
    [name, description]
  );
  const [[row]] = await pool.query('SELECT id FROM stock_categories WHERE name = ?', [name]);
  return row.id;
}

async function upsertSupplier(supplier) {
  await pool.query(
    `INSERT INTO suppliers (name, contact_person, phone, email, address, category, notes, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE contact_person = VALUES(contact_person), phone = VALUES(phone),
       email = VALUES(email), address = VALUES(address), category = VALUES(category)`,
    [
      supplier.name,
      supplier.contactPerson,
      supplier.phone,
      supplier.email,
      supplier.address,
      supplier.category,
      supplier.notes || null,
    ]
  );
  const [[row]] = await pool.query('SELECT id FROM suppliers WHERE name = ?', [supplier.name]);
  return row.id;
}

async function upsertStockItem(item) {
  await pool.query(
    `INSERT INTO stock_items
       (name, sku, category_id, supplier_id, unit, quantity, reorder_level, unit_cost, location, expiry_date, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE name = VALUES(name), category_id = VALUES(category_id),
       supplier_id = VALUES(supplier_id), unit = VALUES(unit), reorder_level = VALUES(reorder_level),
       unit_cost = VALUES(unit_cost), location = VALUES(location), expiry_date = VALUES(expiry_date)`,
    [
      item.name,
      item.sku,
      item.categoryId,
      item.supplierId,
      item.unit,
      item.quantity,
      item.reorderLevel,
      item.unitCost,
      item.location,
      item.expiryDate,
    ]
  );
  const [[row]] = await pool.query('SELECT id FROM stock_items WHERE sku = ?', [item.sku]);
  return row.id;
}

const knowledge = [
  {
    category: 'Registration',
    question: 'How do I register for a new semester?',
    answer_en:
      'Log in to the student portal, open "Registration", confirm your programme and year, select the modules for the semester, and submit. Pay at least the required registration fee before the deadline. After submission, check that your module list shows "Registered". If a module is missing, contact the Registrar within the add/drop period.',
    answer_rw:
      'Injira muri portal y’umunyeshuri, fungura "Kwiyandikisha", emeza icyiciro n’umwaka wawe, hitamo amasomo y’igihembwe, hanyuma wohereze. Banza wishyure amafaranga y’iyandikishwa asabwa mbere y’itariki ntarengwa. Nyuma yo kohereza, reba ko urutonde rw’amasomo rwerekana "Yiyandikishije". Niba isomo ribura, vugana n’Ibiro by’Ibaruwa ry’Amasomo (Registrar) mu gihe cyo kongera cyangwa gukuraho amasomo.',
    keywords: 'register, registration, semester, enroll, modules, iyandikishe, kwiyandikisha, guhitamo amasomo',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Registration',
    question: 'What is the deadline for course registration?',
    answer_en:
      'Course registration normally closes at the end of the second week of the semester. Late registration may be allowed only with written approval from your Dean and payment of a late-registration fee. Check the academic calendar on the student portal for the exact date of your intake.',
    answer_rw:
      'Kwiyandikisha ku masomo bisanzwe birangira mu cyumweru cya kabiri cy’igihembwe. Kwiyandikisha bitinze bishobora kwemererwa gusa niba ufite uruhushya rwanditse ruturutse kwa Dekani wawe kandi wishyuye amafaranga y’ukohereza bitinze. Reba kalendari y’amasomo kuri portal kugira ngo umenye itariki nyayo.',
    keywords: 'deadline, late registration, add drop, itariki ntarengwa, igihe, kwiyandikisha bitinze',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Fees',
    question: 'How can I pay my tuition fees?',
    answer_en:
      'Tuition can be paid through the university bank account or the approved mobile-money code. Always use your student number as the payment reference. After payment, upload the receipt on the student portal under "Fees", or bring it to the Finance Office so that your account is updated. Keep the original receipt.',
    answer_rw:
      'Amafaranga y’ishuri wishyura ukoresheje konti ya banki y’umuryango cyangwa kode ya mobile money yemewe. Buri gihe koresha nimero yawe y’umunyeshuri nk’icyerekezo cy’ubwishyu. Nyuma yo kwishyura, ohereza fagitire kuri portal munsi ya "Amafaranga", cyangwa uyizane ku Biro by’Imari kugira ngo konti yawe ivugururwe. Bika fagitire y’umwimerere.',
    keywords: 'fees, tuition, pay, payment, bank, mobile money, amafaranga, kwishyura, fagitire',
    office_name: 'Finance Office',
    office_contact: 'finance@ku.ac.rw | +250 788 000 102',
  },
  {
    category: 'Fees',
    question: 'What happens if I do not pay tuition on time?',
    answer_en:
      'Students with an outstanding balance may be blocked from examinations or module registration. If you cannot pay by the deadline, visit the Finance Office before the deadline to discuss an approved payment plan. Do not wait until results or exams are withheld.',
    answer_rw:
      'Abanyeshuri bafite amafaranga basigaje barashobora kubuzwa gukora ibizamini cyangwa kwiyandikisha amasomo. Niba udashobora kwishyura mbere y’itariki ntarengwa, jya ku Biro by’Imari mbere y’igihe kugira ngo muganire gahunda y’ubwishyu yemewe. Ntutegereze kugeza ibizamini cyangwa ibisubizo bifungiwe.',
    keywords: 'unpaid, balance, blocked, exam blocked, amafaranga asigaye, kubuzwa ikizamini, payment plan',
    office_name: 'Finance Office',
    office_contact: 'finance@ku.ac.rw | +250 788 000 102',
  },
  {
    category: 'Examinations',
    question: 'Where can I find the examination timetable?',
    answer_en:
      'The official examination timetable is published on the student portal and on the notice boards of your faculty at least two weeks before examinations. Only the published version is official. Any clash must be reported to the Examination Office at least five working days before the examination.',
    answer_rw:
      'Gahunda y’ibizamini yemewe itangazwa kuri portal y’umunyeshuri no ku mbaho z’amatangazo z’ishami ryawe byibuze ibyumweru bibiri mbere y’ibizamini. Verisiyo yatangajwe ni yo yemewe gusa. Impaka z’ibihe by’ibizamini zigomba kumenyeshwa Ibiro by’Ibizamini byibuze iminsi itanu y’akazi mbere y’ikizamini.',
    keywords: 'exam, examination, timetable, schedule, clash, ikizamini, ibizamini, gahunda, impaka',
    office_name: 'Examination Office',
    office_contact: 'exams@ku.ac.rw | +250 788 000 103',
  },
  {
    category: 'Examinations',
    question: 'What are the requirements to sit for examinations?',
    answer_en:
      'To sit for an examination you must be registered for the module, meet the minimum attendance requirement (normally 75%), have no unresolved examination misconduct case, and have paid the required fees. Bring your student ID card to every examination. Students without a valid ID may not be admitted.',
    answer_rw:
      'Kugira ngo ukore ikizamini ugomba kuba wandikishije isomo, kuzuza ijanisha ntarengwa ry’kwitabira amasomo (bisanzwe 75%), kuba nta kibazo cy’uburiganya mu bizamini kitakemutse, no kuba wishyuye amafaranga asabwa. Zana ikarita yawe y’umunyeshuri muri buri kizamini. Abanyeshuri badafite ikarita yemewe ntibashobora kwemererwa.',
    keywords: 'exam eligibility, attendance, 75, requirements, student id, kwemererwa ikizamini, kwitabira',
    office_name: 'Examination Office',
    office_contact: 'exams@ku.ac.rw | +250 788 000 103',
  },
  {
    category: 'Examinations',
    question: 'How do I get my examination results or transcript?',
    answer_en:
      'Semester results are published on the student portal after the Faculty Examination Board approves them. For an official transcript, submit a request at the Registrar with proof of payment of the transcript fee. Transcripts are normally ready within five working days.',
    answer_rw:
      'Ibisubizo by’igihembwe bitangazwa kuri portal nyuma y’uko Inama y’Ibizamini y’Ishami ibyemeza. Niba ushaka transcript yemewe, tumiza ibaruwa ku Biro by’Ibaruwa ry’Amasomo (Registrar) hamwe n’icyemezo cy’kwishyura amafaranga ya transcript. Bisanzwe bitangwa mu minsi itanu y’akazi.',
    keywords: 'results, transcript, marks, grades, ibisubizo, amanota, transcript',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Examinations',
    question: 'How do I apply for a special or supplementary examination?',
    answer_en:
      'Applications for special or supplementary examinations are made through the Examination Office using the prescribed form, with supporting documents (for example a medical certificate) and proof of payment. Check the deadline in the examination announcements. Late applications are normally not accepted.',
    answer_rw:
      'Gusaba ikizamini cy’umwihariko cyangwa icyongera bikorwa binyuze ku Biro by’Ibizamini ukoresheje ifishi yagenwe, hamwe n’impapuro z’ubujurire (urugero icyemezo cy’umuganga) n’icyemezo cy’kwishyura. Reba itariki ntarengwa mu matangazo y’ibizamini. Ubusabe bwatinze ntibwakirwa.',
    keywords: 'special exam, supplementary, resit, retake, medical, ikizamini cy umwihariko, icyongera, ubujurire',
    office_name: 'Examination Office',
    office_contact: 'exams@ku.ac.rw | +250 788 000 103',
  },
  {
    category: 'Academics',
    question: "What is the university's grading scale?",
    answer_en:
      'The university uses a 4.0 GPA scale: A = 4.0 (80-100%), B+ = 3.5 (75-79%), B = 3.0 (70-74%), C+ = 2.5 (65-69%), C = 2.0 (60-64%), D = 1.0 (50-59%), and F = 0 (below 50%). Your semester GPA is the credit-weighted average of your module grades. Contact your academic advisor if you need help interpreting your results.',
    answer_rw:
      'Kaminuza ikoresha uburyo bwa GPA ku gipimo cya 4.0: A = 4.0 (80-100%), B+ = 3.5 (75-79%), B = 3.0 (70-74%), C+ = 2.5 (65-69%), C = 2.0 (60-64%), D = 1.0 (50-59%), na F = 0 (munsi ya 50%). GPA y’igihembwe ni impuzandengo y’amanota urebeye ku mishinga y’amasomo. Vugana n’umujyanama wawe w’amasomo niba ukeneye ubufasha gusobanukirwa ibisubizo.',
    keywords: 'grading, gpa, marks, scale, amanota, uko amanota abarwa, isuzuma',
    office_name: 'Academic Advising Office',
    office_contact: 'academics@ku.ac.rw',
  },
  {
    category: 'Academics',
    question: 'What is academic probation and how can I recover?',
    answer_en:
      'A student whose semester GPA falls below 1.5, or who fails more than half of the registered credits, may be placed on academic probation. During probation you must meet with your academic advisor, follow an approved study plan, and pass the required modules. Repeated probation may lead to suspension. Contact the Dean of your faculty for a personalised recovery plan.',
    answer_rw:
      'Umunyeshuri ufite GPA y’igihembwe iri munsi ya 1.5, cyangwa watsinzwe amasomo menshi yiyandikishije, ashobora gushyirwa mu mwanya w’igerageza ry’amasomo (academic probation). Muri iki gihe ugomba guhura n’umujyanama wawe w’amasomo, gukurikiza gahunda y’ubutabazi yemewe, no gutsinda amasomo asabwa. Gusubiramo uku kugera bishobora gutuma uhagarikwa. Vugana na Dekani w’ishami ryawe kugira ngo ubone gahunda yihariye yo kuzamuka.',
    keywords: 'probation, fail, suspension, gpa low, academic probation, gutsindwa, guhagarikwa, kuzamuka',
    office_name: 'Office of the Dean of Faculty',
    office_contact: 'academics@ku.ac.rw',
  },
  {
    category: 'Timetables',
    question: 'How can I view my class timetable?',
    answer_en:
      'Your personalised class timetable is available on the student portal under "Timetable" after you complete course registration. Faculty notice boards display the same schedule. If your timetable is empty or has a clash, contact the Registrar or your departmental coordinator; do not rely on unofficial WhatsApp schedules.',
    answer_rw:
      'Gahunda yawe y’amasomo iboneka kuri portal y’umunyeshuri munsi ya "Gahunda y’amasomo" nyuma yo kurangiza kwiyandikisha. Imbaho z’amatangazo z’ishami zerekana gahunda imwe. Niba gahunda yawe irimo ubusa cyangwa hari impaka, vugana n’Ibiro by’Ibaruwa ry’Amasomo cyangwa umuyobozi w’ishami; ntukoreshe gahunda za WhatsApp zitari zemewe.',
    keywords: 'timetable, schedule, classes, class times, gahunda y amasomo, amasaha, ikiciro',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Academics',
    question: 'Can I change or add a course after registration?',
    answer_en:
      'Course changes are allowed only during the official add/drop period, normally the first two weeks of the semester. Complete the add/drop form, obtain approval from your academic advisor and the module lecturer, and submit it to the Registrar. Changes after the deadline require exceptional approval from the Dean.',
    answer_rw:
      'Guhindura cyangwa kongera amasomo biremewe gusa mu gihe cyemewe cyo kongera no gukuraho amasomo, bisanzwe ibyumweru bibiri bya mbere by’igihembwe. Uzuza ifishi yo kongera/gukuraho amasomo, ubone uruhushya rw’umujyanama wawe n’umwarimu w’isomo, hanyuma uyishyikirize Ibiro by’Ibaruwa ry’Amasomo. Guhindura nyuma y’itariki ntarengwa bisaba uruhushya rwihariye rwa Dekani.',
    keywords: 'add course, drop course, change course, add drop, guhindura amasomo, kongera isomo, gukuraho isomo',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Timetables',
    question: 'Where can I find the academic calendar?',
    answer_en:
      'The official academic calendar is published on the university website and the student portal at the start of every academic year. It contains registration dates, teaching weeks, examination periods, holidays, and result-release dates. Always check the portal for updates.',
    answer_rw:
      'Kalendari y’amasomo yemewe itangazwa ku rubuga rwa kaminuza no kuri portal y’umunyeshuri mu ntangiriro ya buri mwaka w’amasomo. Irimo amatariki y’iyandikishwa, ibyumweru by’amasomo, ibihe by’ibizamini, iminsi ikiruhuko, n’amatariki yo gutangaza ibisubizo. Buri gihe reba portal kugira ngo umenye amakuru mashya.',
    keywords: 'academic calendar, semester dates, holidays, calendar, kalendari, amatariki, ikiruhuko',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Campus Services',
    question: 'What are the library opening hours and services?',
    answer_en:
      'The main library is open Monday to Friday from 07:00 to 22:00, and Saturday from 09:00 to 17:00. During examinations, extended hours are announced. Students can borrow books with a valid student ID, access e-resources through the library portal, and book group study rooms at the service desk.',
    answer_rw:
      'Isomero rinini rifungura kuwa mbere kugeza kuwa gatanu kuva saa 1 z’ijoro kugeza saa 4 z’ijoro, no kuwa gatandatu kuva saa 3 kugeza saa 11. Mu bihe by’ibizamini hatangazwa amasaha y’inyongera. Abanyeshuri bashobora gukopa ibitabo bakoresheje ikarita y’umunyeshuri, bakoresha e-resources kuri portal y’isomero, kandi bafata ibyumba by’imyigishirize mu matsinda ku biro by’ubufasha.',
    keywords: 'library, books, borrow, study room, e-resources, isomero, ibitabo, gukopa, kwiga',
    office_name: 'University Library',
    office_contact: 'library@ku.ac.rw | +250 788 000 104',
  },
  {
    category: 'Campus Services',
    question: 'How do I reset my student portal password?',
    answer_en:
      'On the portal login page, choose "Forgot password" and follow the instructions sent to your official university email. If you no longer have access to that email, visit the ICT Helpdesk with your student ID. Never share your password or one-time code with anyone, including staff who contact you by phone.',
    answer_rw:
      'Ku paji yo kwinjira muri portal, hitamo "Wibagiwe ijambo ry’ibanga" hanyuma ukurikize amabwiriza yoherejwe kuri email yawe yemewe ya kaminuza. Niba utakibasha kwinjira kuri iyo email, jya ku Biro by’Ubufasha mu Byuma (ICT) ufite ikarita yawe y’umunyeshuri. Ntukagabire ijambo ry’ibanga cyangwa kode y’igihe kimwe n’umuntu uwo ari we wese, harimo abakoherereje telefoni.',
    keywords: 'password reset, portal, login problem, ict, email, ijambo ry ibanga, portal, ubufasha',
    office_name: 'ICT Helpdesk',
    office_contact: 'ict@ku.ac.rw | +250 788 000 105',
  },
  {
    category: 'Campus Services',
    question: 'How do I replace a lost student ID card?',
    answer_en:
      'Report the loss at the Registrar or Security Office immediately, then apply for a replacement with a passport photo, your student number, and payment of the replacement fee. A temporary identification letter may be issued while you wait. Report a stolen card to the police as well.',
    answer_rw:
      'Menyesha ihuriro ry’ikarita yawe ku Biro by’Ibaruwa ry’Amasomo cyangwa iby’Umutekano ako kanya, hanyuma usabe indi ikarita utanga ifoto ya pasiporo, nimero yawe y’umunyeshuri, n’icyemezo cy’kwishyura amafaranga y’ikarita nshya. Hashobora gutangwa ibaruwa y’igihe gito y’indangamuntu mu gihe utegereje. Niba yibwe, menyesha na polisi.',
    keywords: 'student id, lost card, replace id, id card, ikarita y umunyeshuri, gutakaza, indi ikarita',
    office_name: "Registrar's Office",
    office_contact: 'registrar@ku.ac.rw | +250 788 000 101',
  },
  {
    category: 'Campus Services',
    question: 'How can I apply for student accommodation?',
    answer_en:
      'Accommodation applications open before the start of each semester and are made through the Dean of Students Office or the portal when the application window is announced. Priority is given to students living far from campus and to first-year students. Keep the confirmation and payment receipt.',
    answer_rw:
      'Ubusabe bw’amazu y’abanyeshuri butangira mbere y’intangiriro ya buri gihembwe kandi busabwa binyuze ku Biro by’Umuyobozi w’Abanyeshuri cyangwa kuri portal igihe umwanya watangajwe. Banza guhabwa urwanya abanyeshuri baba kure y’ikigo n’abanyeshuri b’umwaka wa mbere. Bika icyemezo cy’ubusabe na fagitire y’ubwishyu.',
    keywords: 'accommodation, hostel, housing, dormitory, amazu, hostel, aho kuba, ubusabe',
    office_name: 'Dean of Students Office',
    office_contact: 'students@ku.ac.rw | +250 788 000 106',
  },
  {
    category: 'Campus Services',
    question: 'Where can I get health services on campus?',
    answer_en:
      'The campus clinic provides first aid, general consultations, and referral services. It is open Monday to Friday from 08:00 to 17:00. In an emergency outside those hours, contact campus security or the nearest hospital. Bring your student ID and health insurance card.',
    answer_rw:
      'Ibigo nderabuzima by’ikigo bitanga ubufasha bw’ibanze, ubujyanama rusange, no kohereza ku bitaro. Bifungura kuwa mbere kugeza kuwa gatanu kuva saa 2 kugeza saa 11. Mu gihe cy’ihutirwa hanze y’amasaha, vugana n’umutekano w’ikigo cyangwa ibitaro biri hafi. Zana ikarita yawe y’umunyeshuri n’iy’ubwishingizi bw’ubuzima.',
    keywords: 'health, clinic, sick, medical, hospital, ubuzima, ivuriro, umuganga, ubwishingizi',
    office_name: 'Campus Health Clinic',
    office_contact: 'clinic@ku.ac.rw | +250 788 000 107',
  },
  {
    category: 'Meal Card',
    question: 'How does the digital meal card work?',
    answer_en:
      'Each student with an active meal subscription can open "Meal Card" in UniMeal and generate a secure QR code. The code refreshes automatically and can be used only once. Restaurant staff scan it to confirm that you have an active plan and have not yet collected that meal today. Lunch and dinner are each allowed once per day.',
    answer_rw:
      'Buri munyeshuri ufite ubwiyandikishije bw’amafunguro akora ashobora gufungura "Ikarita y’Amafunguro" muri UniMeal agakora QR code y’umutekano. Kode isimburwa ubwayo kandi ishobora gukoreshwa rimwe gusa. Abakozi ba resitora bayisikana kugira ngo bemeze ko ufite gahunda ikora kandi ko utarasoza ifunguro rya uwo munsi. Ifunguro rya saa sita na nimugoroba buri rimwe ryemewe inshuro imwe ku munsi.',
    keywords: 'meal card, qr code, scan, lunch, dinner, subscription, ikarita y amafunguro, qr, ifunguro, saa sita, nimugoroba',
    office_name: 'Campus Restaurant / Student Affairs',
    office_contact: 'restaurant@ku.ac.rw | students@ku.ac.rw',
  },
  {
    category: 'Meal Card',
    question: 'How much does a meal plan cost and how do I subscribe?',
    answer_en:
      'The Lunch Plan and Dinner Plan each cost RWF 25,000 for 30 days. The Full Meal Plan, covering lunch and dinner, costs RWF 45,000 for 30 days. The Full Meal Plan - Semester covers lunch and dinner for 120 days and costs RWF 165,000. Pay at the Finance Office or by the approved mobile money and bank channels. An administrator records the payment and activates the subscription, after which the meal card becomes available immediately.',
    answer_rw:
      'Gahunda y’Ifunguro rya Saa Sita n’Irya Nimugoroba buri imwe igura amafaranga 25,000 FRW ku minsi 30. Gahunda yuzuye y’amafunguro, irimo saa sita na nimugoroba, igura 45,000 FRW ku minsi 30. Gahunda yuzuye y’isemester irimo saa sita na nimugoroba ku minsi 120 igura 165,000 FRW. Wishyura ku Ibiro by’Imari cyangwa ukoresheje mobile money na banki byemewe. Umuyobozi yandika ubwishyu agahita yemeza ubwiyandikishije, nuko ikarita y’amafunguro iboneka ako kanya.',
    keywords: 'meal plan, meal plan price, price, cost, how much, subscription, subscribe, payment, lunch plan, dinner plan, full meal plan, semester, amafaranga y amafunguro, igiciro, kwiyandikisha, ubwishyu',
    office_name: 'Finance Office / Campus Restaurant',
    office_contact: 'finance@ku.ac.rw | restaurant@ku.ac.rw | +250 788 000 105',
  },
  {
    category: 'Meal Card',
    question: 'What are the restaurant meal times?',
    answer_en:
      'Lunch is served from 10:00 to 16:00 and dinner from 17:00 to 22:00, Monday to Sunday. Service outside these hours is not covered by the standard meal plan. The restaurant is located next to the main library; the menu for the week is posted at the entrance and in UniMeal announcements.',
    answer_rw:
      'Ifunguro rya saa sita ritangwa kuva saa 4 kugeza saa 10, n’irya nimugoroba kuva saa 11 kugeza saa 4 z’ijoro, kuva kuwa mbere kugeza ku cyumweru. Serivisi hanze y’amasaha aya ntabwo ikorwa muri gahunda isanzwe y’amafunguro. Resitora iherereye iruhande rw’isomero rinini; menu y’icyumweru ishyirwa ku muryango no mu matangazo ya UniMeal.',
    keywords: 'meal time, lunch time, dinner time, restaurant hours, amasaha y amafunguro, saa sita, nimugoroba, resitora',
    office_name: 'Campus Restaurant',
    office_contact: 'restaurant@ku.ac.rw',
  },
  {
    category: 'Meal Card',
    question: 'What should I do if my QR code is not accepted?',
    answer_en:
      'First, refresh the QR code in your Meal Card page; codes expire after about two minutes. Make sure your subscription is active for today and that this meal has not already been recorded. If the problem continues, ask staff to check the message on the scanner and contact Student Affairs or the restaurant supervisor. Never ask another student to use their card for you.',
    answer_rw:
      'Banza uvugurure QR code ku paji y’Ikarita y’Amafunguro; kode irangira nyuma y’iminota ibiri. Emeza ko ubwiyandikishije bwawe bukora uyu munsi kandi ko iryo funguro ritari ryaranditswe. Niba ikibazo gikomeje, saba umukozi ureba ubutumwa buri kuri scanner hanyuma uvugane n’Ibiro by’Abanyeshuri cyangwa umuyobozi wa resitora. Ntukasabe undi munyeshuri gukoresha ikarita ye mu mwanya wawe.',
    keywords: 'qr not working, error, scanner, duplicate meal, expired code, qr idakora, ikosa, inshuro ebyiri',
    office_name: 'Student Affairs Office',
    office_contact: 'students@ku.ac.rw | +250 788 000 106',
  },
  {
    category: 'Policies',
    question: 'What is the attendance policy?',
    answer_en:
      'Students are expected to attend at least 75% of lectures and practical sessions for each module. Attendance may be recorded manually or through the portal. Missing more than 25% without an approved reason can result in being barred from the final examination. Submit medical or exceptional absence evidence to your faculty within five working days.',
    answer_rw:
      'Abanyeshuri basabwa kwitabira nibura 75% by’amasomo n’imikorere ku isomo ryose. Kwitabira gishobora kwandikwa mu ntoki cyangwa kuri portal. Kubura irengagiza 25% nta mpamvu yemewe bishobora gutuma ubuzwa ikizamini cya nyuma. Ohereza icyemezo cy’uburwayi cyangwa impamvu zidasanzwe ku ishami ryawe mu minsi itanu y’akazi.',
    keywords: 'attendance, 75 percent, absent, miss class, kwitabira, kubura amasomo, ijanisha',
    office_name: 'Office of the Dean of Faculty',
    office_contact: 'academics@ku.ac.rw',
  },
  {
    category: 'Policies',
    question: 'What is the policy on academic integrity and plagiarism?',
    answer_en:
      'Academic dishonesty, including plagiarism, cheating, unauthorised collaboration, and falsification of documents, is a serious offence. Penalties range from zero marks on an assessment to suspension or expulsion. Cite all sources using the style required by your faculty. If you are unsure, ask your lecturer or the academic integrity office before submitting.',
    answer_rw:
      'Uburiganya mu masomo, harimo kwiba ibyanditswe (plagiarism), uburiganya mu bizamini, gukorera hamwe nta ruhushya, no guhindura inyandiko, ni icyaha gikomeye. Ibihano biva ku manota 0 ku isuzuma kugeza ku guhagarikwa cyangwa kwirukana. Tanga aho wakuye amakuru ukoresheje uburyo busabwa n’ishami ryawe. Niba utazi, baza umwarimu cyangwa ibiro by’ubunyangamugayo mbere yo kohereza.',
    keywords: 'plagiarism, cheating, academic integrity, misconduct, uburiganya, plagiarism, kwiba ibyanditswe, ikosa',
    office_name: 'Academic Integrity Office',
    office_contact: 'integrity@ku.ac.rw',
  },
  {
    category: 'Announcements',
    question: 'Where do I find official university announcements?',
    answer_en:
      'Official announcements are published on the student portal, the university website, official email, and notice boards. UniMeal also displays relevant meal and student announcements in your dashboard. Treat messages from unofficial social-media pages with caution and verify them at the relevant office.',
    answer_rw:
      'Amatangazo yemewe atangazwa kuri portal y’umunyeshuri, urubuga rwa kaminuza, email yemewe, no ku mbaho z’amatangazo. UniMeal kandi yerekana amatangazo ajyanye n’amafunguro n’abanyeshuri kuri dashboard yawe. Amakuru aturutse ku mapaji adasanzwe y’imbuga mbaru ndetse bayafate nk’ayakwiriye gusuzumwa, kandi yemezwe ku biro bikwiye.',
    keywords: 'announcement, notice, news, official, matangazo, amakuru, itangazo',
    office_name: 'Communications Office',
    office_contact: 'info@ku.ac.rw',
  },
  {
    category: 'FAQ',
    question: 'Who do I contact for general student support?',
    answer_en:
      'For academic matters, contact your academic advisor or the Registrar. For fees, contact Finance. For examinations, contact the Examination Office. For welfare, accommodation, and meal issues, contact the Dean of Students. For portal or email problems, contact the ICT Helpdesk. Include your full name and student number in every message.',
    answer_rw:
      'Ku bibazo by’amasomo, vugana n’umujyanama wawe w’amasomo cyangwa Ibiro by’Ibaruwa ry’Amasomo. Ku mafaranga, vugana n’Ibiro by’Imari. Ku bizamini, vugana n’Ibiro by’Ibizamini. Ku mibereho, amazu n’amafunguro, vugana n’Umuyobozi w’Abanyeshuri. Ku bibazo bya portal cyangwa email, vugana n’Ibiro by’Ubufasha mu Byuma (ICT). Shakira izina ryawe ryuzuye na nimero yawe y’umunyeshuri muri buri butumwa.',
    keywords: 'contact, support, help, office, who to contact, ubufasha, biro, vugana, ikibazo',
    office_name: 'Student Affairs Office',
    office_contact: 'students@ku.ac.rw | +250 788 000 106',
  },
];

const announcements = [
  {
    title: 'Digital meal card rollout complete',
    body:
      'All students should now use the UniMeal digital meal card instead of paper meal slips. Open the Meal Card page, generate your secure QR code, and present it to restaurant staff at lunch or dinner. Paper slips will not be accepted from next Monday.',
    audience: 'students',
  },
  {
    title: 'Lunch service extended during examination week',
    body:
      'During examination week, lunch service will run until 17:00 at the Main Campus Restaurant. Dinner remains available from 17:00 to 22:00. Please carry your student ID alongside your meal QR code.',
    audience: 'all',
  },
  {
    title: 'Examination timetable released',
    body:
      'The official end-of-semester examination timetable is now available on the student portal. Report any timetable clash to the Examination Office within five working days. Bring your student ID to every examination.',
    audience: 'students',
  },
  {
    title: 'Staff scanner maintenance window',
    body:
      'The meal verification scanner will undergo scheduled maintenance on Sunday from 06:00 to 07:00. During this window, staff should use the manual token entry option. Normal QR scanning will resume immediately afterwards.',
    audience: 'staff',
  },
];

async function seedStock(managerId) {
  const today = todayKigali();

  const catDry = await upsertCategory('Dry Goods', 'Grains, flour, rice and cereals');
  const catFresh = await upsertCategory('Fresh Produce', 'Vegetables, fruits and tubers');
  const catProtein = await upsertCategory('Proteins', 'Meat, fish, eggs and legumes');
  const catDairy = await upsertCategory('Dairy & Fats', 'Milk, cooking oil and margarine');
  const catBeverage = await upsertCategory('Beverages', 'Water, juice and tea');

  const supGrains = await upsertSupplier({
    name: 'Kigali Grain Suppliers Ltd',
    contactPerson: 'Joseph Kagabo',
    phone: '+250 788 300 101',
    email: 'sales@kigaligrain.rw',
    address: 'Nyabugogo, Kigali',
    category: 'Dry Goods',
  });
  const supFresh = await upsertSupplier({
    name: 'Nyagatare Fresh Farms',
    contactPerson: 'Marie Uwimana',
    phone: '+250 788 300 102',
    email: 'orders@nyagatarefresh.rw',
    address: 'Nyagatare, Eastern Province',
    category: 'Fresh Produce',
  });
  const supMeat = await upsertSupplier({
    name: 'Muhabura Meat & Poultry',
    contactPerson: 'Patrick Nsengiyumva',
    phone: '+250 788 300 103',
    email: 'supply@muhaburameat.rw',
    address: 'Musanze, Northern Province',
    category: 'Proteins',
  });
  const supDairy = await upsertSupplier({
    name: 'Inyange Industries',
    contactPerson: 'Claudine Bayisenge',
    phone: '+250 788 300 104',
    email: 'b2b@inyange.rw',
    address: 'Masaka, Kigali',
    category: 'Dairy & Fats',
  });

  const items = [
    { name: 'Maize Flour', sku: 'DG-MAIZE', categoryId: catDry, supplierId: supGrains, unit: 'kg', quantity: 480, reorderLevel: 120, unitCost: 750, location: 'Dry Store A', expiryDate: addDays(today, 120) },
    { name: 'Rice (Long Grain)', sku: 'DG-RICE', categoryId: catDry, supplierId: supGrains, unit: 'kg', quantity: 350, reorderLevel: 150, unitCost: 1100, location: 'Dry Store A', expiryDate: addDays(today, 200) },
    { name: 'Cooking Oil', sku: 'DF-OIL', categoryId: catDairy, supplierId: supDairy, unit: 'litre', quantity: 90, reorderLevel: 100, unitCost: 2200, location: 'Dry Store B', expiryDate: addDays(today, 90) },
    { name: 'Beans (Dry)', sku: 'PT-BEANS', categoryId: catProtein, supplierId: supGrains, unit: 'kg', quantity: 260, reorderLevel: 100, unitCost: 900, location: 'Dry Store A', expiryDate: addDays(today, 240) },
    { name: 'Fresh Tomatoes', sku: 'FP-TOMATO', categoryId: catFresh, supplierId: supFresh, unit: 'kg', quantity: 65, reorderLevel: 40, unitCost: 600, location: 'Cold Room 1', expiryDate: addDays(today, 5) },
    { name: 'Onions', sku: 'FP-ONION', categoryId: catFresh, supplierId: supFresh, unit: 'kg', quantity: 38, reorderLevel: 45, unitCost: 550, location: 'Cold Room 1', expiryDate: addDays(today, 20) },
    { name: 'Irish Potatoes', sku: 'FP-POTATO', categoryId: catFresh, supplierId: supFresh, unit: 'kg', quantity: 310, reorderLevel: 120, unitCost: 400, location: 'Cold Room 2', expiryDate: addDays(today, 30) },
    { name: 'Carrots', sku: 'FP-CARROT', categoryId: catFresh, supplierId: supFresh, unit: 'kg', quantity: 12, reorderLevel: 25, unitCost: 700, location: 'Cold Room 2', expiryDate: addDays(today, 12) },
    { name: 'Beef', sku: 'PT-BEEF', categoryId: catProtein, supplierId: supMeat, unit: 'kg', quantity: 54, reorderLevel: 30, unitCost: 4200, location: 'Freezer 1', expiryDate: addDays(today, 9) },
    { name: 'Chicken', sku: 'PT-CHICKEN', categoryId: catProtein, supplierId: supMeat, unit: 'kg', quantity: 0, reorderLevel: 25, unitCost: 3800, location: 'Freezer 1', expiryDate: addDays(today, 60) },
    { name: 'Eggs', sku: 'PT-EGGS', categoryId: catProtein, supplierId: supMeat, unit: 'tray', quantity: 26, reorderLevel: 20, unitCost: 3600, location: 'Cold Room 1', expiryDate: addDays(today, 3) },
    { name: 'Fresh Milk', sku: 'DF-MILK', categoryId: catDairy, supplierId: supDairy, unit: 'litre', quantity: 120, reorderLevel: 60, unitCost: 800, location: 'Cold Room 3', expiryDate: addDays(today, 4) },
    { name: 'Table Water (1L)', sku: 'BV-WATER', categoryId: catBeverage, supplierId: supDairy, unit: 'crate', quantity: 40, reorderLevel: 15, unitCost: 6000, location: 'Dry Store B', expiryDate: addDays(today, 300) },
  ];

  const itemIds = {};
  for (const item of items) {
    const id = await upsertStockItem(item);
    itemIds[item.sku] = id;
    const [[movement]] = await pool.query(
      `SELECT id FROM stock_movements WHERE item_id = ? AND reference = 'OPENING' LIMIT 1`,
      [id]
    );
    if (!movement && item.quantity > 0) {
      await pool.query(
        `INSERT INTO stock_movements
           (item_id, movement_type, quantity, balance_after, unit_cost, expiry_date, reference, reason, user_id)
         VALUES (?, 'in', ?, ?, ?, ?, 'OPENING', 'Opening balance', ?)`,
        [id, item.quantity, item.quantity, item.unitCost, item.expiryDate, managerId]
      );
    }
  }

  const rules = [
    { mealType: 'all', itemId: itemIds['DG-MAIZE'], quantity: 0.2 },
    { mealType: 'all', itemId: itemIds['DG-RICE'], quantity: 0.15 },
    { mealType: 'all', itemId: itemIds['DF-OIL'], quantity: 0.03 },
    { mealType: 'all', itemId: itemIds['PT-BEANS'], quantity: 0.1 },
    { mealType: 'lunch', itemId: itemIds['PT-BEEF'], quantity: 0.12 },
    { mealType: 'dinner', itemId: itemIds['PT-CHICKEN'], quantity: 0.12 },
    { mealType: 'all', itemId: itemIds['FP-POTATO'], quantity: 0.25 },
    { mealType: 'all', itemId: itemIds['FP-TOMATO'], quantity: 0.08 },
    { mealType: 'all', itemId: itemIds['FP-ONION'], quantity: 0.05 },
  ];
  for (const rule of rules) {
    await pool.query(
      `INSERT INTO consumption_rules (meal_type, item_id, quantity, active)
       VALUES (?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), active = 1`,
      [rule.mealType, rule.itemId, rule.quantity]
    );
  }

  const purchases = [
    {
      supplierId: supGrains,
      invoice: 'INV-KG-2026-014',
      date: addDays(today, -12),
      items: [
        { itemId: itemIds['DG-MAIZE'], quantity: 200, unitCost: 750, expiryDate: addDays(today, 150) },
        { itemId: itemIds['DG-RICE'], quantity: 150, unitCost: 1100, expiryDate: addDays(today, 220) },
        { itemId: itemIds['PT-BEANS'], quantity: 120, unitCost: 900, expiryDate: addDays(today, 260) },
      ],
    },
    {
      supplierId: supFresh,
      invoice: 'INV-NF-2026-231',
      date: addDays(today, -5),
      items: [
        { itemId: itemIds['FP-TOMATO'], quantity: 60, unitCost: 600, expiryDate: addDays(today, 6) },
        { itemId: itemIds['FP-POTATO'], quantity: 180, unitCost: 400, expiryDate: addDays(today, 35) },
        { itemId: itemIds['FP-CARROT'], quantity: 30, unitCost: 700, expiryDate: addDays(today, 14) },
      ],
    },
    {
      supplierId: supMeat,
      invoice: 'INV-MM-2026-088',
      date: addDays(today, -2),
      items: [
        { itemId: itemIds['PT-BEEF'], quantity: 40, unitCost: 4200, expiryDate: addDays(today, 10) },
        { itemId: itemIds['PT-EGGS'], quantity: 20, unitCost: 3600, expiryDate: addDays(today, 8) },
      ],
    },
  ];

  for (const purchase of purchases) {
    const [[existing]] = await pool.query('SELECT id FROM purchases WHERE invoice_number = ?', [
      purchase.invoice,
    ]);
    if (existing) continue;
    const total = purchase.items.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);
    const [result] = await pool.query(
      `INSERT INTO purchases (supplier_id, invoice_number, purchase_date, status, total_amount, recorded_by)
       VALUES (?, ?, ?, 'received', ?, ?)`,
      [purchase.supplierId, purchase.invoice, purchase.date, total, managerId]
    );
    for (const line of purchase.items) {
      await pool.query(
        `INSERT INTO purchase_items (purchase_id, item_id, quantity, unit_cost, line_total, expiry_date)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          result.insertId,
          line.itemId,
          line.quantity,
          line.unitCost,
          line.quantity * line.unitCost,
          line.expiryDate,
        ]
      );
    }
  }

  const wasteSamples = [
    { sku: 'FP-TOMATO', quantity: 4, reason: 'Spoiled in storage' },
    { sku: 'DF-MILK', quantity: 6, reason: 'Expired before use' },
  ];
  for (const sample of wasteSamples) {
    const [[item]] = await pool.query('SELECT quantity FROM stock_items WHERE sku = ?', [sample.sku]);
    const [[already]] = await pool.query(
      `SELECT id FROM stock_movements WHERE item_id = ? AND movement_type = 'waste' LIMIT 1`,
      [itemIds[sample.sku]]
    );
    if (!already && Number(item.quantity) > sample.quantity) {
      const balance = Number(item.quantity) - sample.quantity;
      await pool.query('UPDATE stock_items SET quantity = ? WHERE sku = ?', [balance, sample.sku]);
      await pool.query(
        `INSERT INTO stock_movements
           (item_id, movement_type, quantity, balance_after, reference, reason, user_id)
         VALUES (?, 'waste', ?, ?, 'STOCKTAKE', ?, ?)`,
        [itemIds[sample.sku], sample.quantity, balance, sample.reason, managerId]
      );
    }
  }
}

async function seed() {
  console.log('[seed] Seeding UniMeal demo data...');

  const adminId = await upsertUser({
    fullName: 'Diane Mukamurenzi',
    email: 'admin@university.ac.rw',
    password: PASSWORD.admin,
    role: 'admin',
    phone: '+250 788 100 001',
  });

  const staffId = await upsertUser({
    fullName: 'Eric Habimana',
    email: 'staff@university.ac.rw',
    password: PASSWORD.staff,
    role: 'staff',
    phone: '+250 788 100 002',
  });
  await pool.query(
    `INSERT INTO staff_profiles (user_id, staff_number, restaurant_name, position)
     VALUES (?, 'STF-001', 'Main Campus Restaurant', 'Restaurant Supervisor')
     ON DUPLICATE KEY UPDATE restaurant_name=VALUES(restaurant_name), position=VALUES(position)`,
    [staffId]
  );

  const stockManagerId = await upsertUser({
    fullName: 'Grace Ingabire',
    email: 'stock@university.ac.rw',
    password: PASSWORD.stockManager,
    role: 'stock_manager',
    phone: '+250 788 100 003',
  });
  await pool.query(
    `INSERT INTO staff_profiles (user_id, staff_number, restaurant_name, position)
     VALUES (?, 'STK-001', 'Main Campus Restaurant', 'Stock Manager')
     ON DUPLICATE KEY UPDATE restaurant_name=VALUES(restaurant_name), position=VALUES(position)`,
    [stockManagerId]
  );

  const aliceId = await upsertStudent({
    fullName: 'Alice Uwase',
    email: 'student@university.ac.rw',
    phone: '+250 788 200 001',
    studentNumber: 'REG-2026-001',
    program: 'Computer Science',
    department: 'School of ICT',
    yearOfStudy: 3,
  });
  const brianId = await upsertStudent({
    fullName: 'Brian Niyonzima',
    email: 'brian@university.ac.rw',
    phone: '+250 788 200 002',
    studentNumber: 'BUS-2026-014',
    program: 'Business Administration',
    department: 'School of Business',
    yearOfStudy: 2,
  });
  const claudineId = await upsertStudent({
    fullName: 'Claudine Mukamana',
    email: 'claudine@university.ac.rw',
    phone: '+250 788 200 003',
    studentNumber: 'NUR-2026-007',
    program: 'Nursing',
    department: 'School of Health Sciences',
    yearOfStudy: 4,
  });

  const bothPkg = await upsertPackage({
    name: 'Full Meal Plan',
    description: 'Lunch and dinner, seven days a week',
    mealScope: 'both',
    price: 45000,
    durationDays: 30,
  });
  const lunchPkg = await upsertPackage({
    name: 'Lunch Plan',
    description: 'Lunch only, seven days a week',
    mealScope: 'lunch',
    price: 25000,
    durationDays: 30,
  });
  const dinnerPkg = await upsertPackage({
    name: 'Dinner Plan',
    description: 'Dinner only, seven days a week',
    mealScope: 'dinner',
    price: 25000,
    durationDays: 30,
  });
  await upsertPackage({
    name: 'Full Meal Plan - Semester',
    description: 'Lunch and dinner for a full 120-day semester',
    mealScope: 'both',
    price: 165000,
    durationDays: 120,
  });

  await ensureSubscriptionAndPayment(aliceId, bothPkg, adminId, {
    amount: 45000,
    reference: 'DEMO-PAY-ALICE-001',
    offsetDays: 10,
  });
  await ensureSubscriptionAndPayment(brianId, lunchPkg, adminId, {
    amount: 25000,
    reference: 'DEMO-PAY-BRIAN-001',
    offsetDays: 8,
  });
  await ensureSubscriptionAndPayment(claudineId, bothPkg, adminId, {
    amount: 45000,
    reference: 'DEMO-PAY-CLAUDINE-001',
    offsetDays: 14,
  });

  for (const item of announcements) {
    await pool.query(
      `INSERT INTO announcements (title, body, audience, active, created_by)
       VALUES (?, ?, ?, 1, ?)
       ON DUPLICATE KEY UPDATE body=VALUES(body), audience=VALUES(audience), active=1`,
      [item.title, item.body, item.audience, adminId]
    );
  }

  for (const item of knowledge) {
    await pool.query(
      `INSERT INTO ai_knowledge
        (category, question, answer_en, answer_rw, keywords, office_name, office_contact, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE category=VALUES(category), answer_en=VALUES(answer_en),
         answer_rw=VALUES(answer_rw), keywords=VALUES(keywords), office_name=VALUES(office_name),
         office_contact=VALUES(office_contact), updated_by=VALUES(updated_by)`,
      [
        item.category,
        item.question,
        item.answer_en,
        item.answer_rw,
        item.keywords,
        item.office_name,
        item.office_contact,
        adminId,
      ]
    );
  }

  const today = todayKigali();
  const demoStudents = [
    { id: aliceId, scope: 'both' },
    { id: brianId, scope: 'lunch' },
    { id: claudineId, scope: 'both' },
  ];

  for (let day = 7; day >= 1; day -= 1) {
    const date = addDays(today, -day);
    for (const [index, student] of demoStudents.entries()) {
      if ((day + index) % 4 !== 0) {
        await pool.query(
          `INSERT IGNORE INTO meal_records (student_id, meal_type, meal_date, served_by, served_at)
           VALUES (?, 'lunch', ?, ?, ?)`,
          [student.id, date, staffId, `${date} 12:${String(10 + index * 7).padStart(2, '0')}:00`]
        );
      }
      if (student.scope === 'both' && (day + index) % 3 !== 0) {
        await pool.query(
          `INSERT IGNORE INTO meal_records (student_id, meal_type, meal_date, served_by, served_at)
           VALUES (?, 'dinner', ?, ?, ?)`,
          [student.id, date, staffId, `${date} 19:${String(5 + index * 9).padStart(2, '0')}:00`]
        );
      }
    }
  }

  await pool.query(
    `INSERT IGNORE INTO meal_records (student_id, meal_type, meal_date, served_by, served_at)
     VALUES (?, 'lunch', ?, ?, NOW())`,
    [brianId, today, staffId]
  );

  await seedStock(stockManagerId);

  await pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, details, ip)
     VALUES (?, 'SYSTEM_SEED', 'system', 'seed', ?, '127.0.0.1')`,
    [adminId, JSON.stringify({ message: 'Demo data seeded', students: 3, knowledge: knowledge.length })]
  );

  console.log('[seed] Done.');
  console.log('  Admin:         admin@university.ac.rw / Admin@12345');
  console.log('  Staff:         staff@university.ac.rw / Staff@12345');
  console.log('  Stock Manager: stock@university.ac.rw / Stock@12345');
  console.log('  Student:       student@university.ac.rw / Student@12345');
}

seed()
  .then(() => pool.end())
  .catch(async (error) => {
    console.error('[seed] Failed:', error);
    await pool.end();
    process.exit(1);
  });
