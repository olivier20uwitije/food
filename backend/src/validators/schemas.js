const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(160);
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');
const phone = z
  .string()
  .trim()
  .max(32)
  .regex(/^[0-9+\s()-]*$/, 'Enter a valid phone number')
  .optional()
  .or(z.literal(''));
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format');
const profilePicture = z
  .string()
  .trim()
  .max(700000, 'Profile picture is too large')
  .regex(
    /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/,
    'Profile picture must be a PNG, JPG or WebP image'
  )
  .optional()
  .or(z.literal(''));

const studentFields = {
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email,
  phone,
  profilePicture,
  studentNumber: z
    .string()
    .trim()
    .min(3, 'Student number is required')
    .max(40)
    .regex(/^[A-Za-z0-9/_-]+$/, 'Student number contains invalid characters'),
  program: z.string().trim().min(2, 'Programme is required').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  yearOfStudy: z.coerce.number().int().min(1).max(9).optional(),
};

const staffFields = {
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email,
  phone,
  staffNumber: z
    .string()
    .trim()
    .min(2, 'Staff number is required')
    .max(40)
    .regex(/^[A-Za-z0-9/_-]+$/, 'Staff number contains invalid characters'),
  restaurantName: z.string().trim().min(2).max(120),
  position: z.string().trim().max(80).optional().or(z.literal('')),
};

const registerSchema = z.object({
  ...studentFields,
  password,
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: password,
});

const updateProfileSchema = z.object({
  phone,
});

const verifyMealSchema = z.object({
  token: z.string().trim().min(10, 'Scan a valid meal QR code').max(400),
  mealType: z.enum(['lunch', 'dinner']),
});

const verifyBackupMealSchema = z.object({
  studentNumber: z.string().trim().min(3, 'Enter the student number').max(40),
  code: z
    .string()
    .trim()
    .min(6, 'Enter the backup code shown on the meal card')
    .max(32)
    .regex(/^[A-Za-z0-9\s-]+$/, 'Backup codes contain letters, numbers and dashes only'),
  mealType: z.enum(['lunch', 'dinner']),
});

const askAiSchema = z.object({
  question: z.string().trim().min(2, 'Ask a question').max(500),
  language: z.enum(['en', 'rw']).default('en'),
});

const adminCreateStudentSchema = z.object({
  ...studentFields,
  password,
  status: z.enum(['active', 'inactive']).optional(),
});

const adminUpdateStudentSchema = z.object({
  fullName: studentFields.fullName.optional(),
  email: email.optional(),
  phone,
  studentNumber: studentFields.studentNumber.optional(),
  program: studentFields.program.optional(),
  department: studentFields.department,
  yearOfStudy: studentFields.yearOfStudy,
  status: z.enum(['active', 'inactive']).optional(),
});

const adminCreateStaffSchema = z.object({
  ...staffFields,
  password,
  status: z.enum(['active', 'inactive']).optional(),
});

const adminUpdateStaffSchema = z.object({
  fullName: staffFields.fullName.optional(),
  email: email.optional(),
  phone,
  staffNumber: staffFields.staffNumber.optional(),
  restaurantName: staffFields.restaurantName.optional(),
  position: staffFields.position,
  status: z.enum(['active', 'inactive']).optional(),
});

const resetPasswordSchema = z.object({
  newPassword: password,
});

const adminCreateStockManagerSchema = z.object({
  ...staffFields,
  password,
  status: z.enum(['active', 'inactive']).optional(),
});

const adminUpdateStockManagerSchema = z.object({
  fullName: staffFields.fullName.optional(),
  email: email.optional(),
  phone,
  staffNumber: staffFields.staffNumber.optional(),
  restaurantName: staffFields.restaurantName.optional(),
  position: staffFields.position,
  status: z.enum(['active', 'inactive']).optional(),
});

const packageSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(255).optional().or(z.literal('')),
  mealScope: z.enum(['lunch', 'dinner', 'both']),
  price: z.coerce.number().min(0).max(99999999),
  durationDays: z.coerce.number().int().min(1).max(365),
  active: z.coerce.boolean().optional(),
});

const packageUpdateSchema = packageSchema.partial();

const paymentSchema = z.object({
  studentId: z.coerce.number().int().positive('Select a student'),
  packageId: z.coerce.number().int().positive().optional().nullable(),
  amount: z.coerce.number().positive('Amount must be greater than zero').max(99999999),
  method: z.enum(['mobile_money', 'bank', 'cash']).default('mobile_money'),
  reference: z.string().trim().max(80).optional().or(z.literal('')),
  status: z.enum(['pending', 'completed', 'failed', 'refunded']).default('completed'),
  activateSubscription: z.coerce.boolean().default(true),
});

const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(180),
  body: z.string().trim().min(10, 'Write a clear announcement').max(8000),
  audience: z.enum(['all', 'students', 'staff']).default('all'),
  active: z.coerce.boolean().optional(),
});

const announcementUpdateSchema = announcementSchema.partial();

const knowledgeSchema = z.object({
  category: z.string().trim().min(2, 'Category is required').max(80),
  question: z.string().trim().min(5, 'Question is required').max(255),
  answerEn: z.string().trim().min(10, 'English answer is required').max(10000),
  answerRw: z.string().trim().min(10, 'Kinyarwanda answer is required').max(10000),
  keywords: z.string().trim().max(600).optional().or(z.literal('')),
  officeName: z.string().trim().max(140).optional().or(z.literal('')),
  officeContact: z.string().trim().max(180).optional().or(z.literal('')),
});

const knowledgeUpdateSchema = knowledgeSchema.partial();

const paginationQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
};

const listQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
});

const studentListQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const mealHistoryQuerySchema = z.object({
  ...paginationQuery,
  mealType: z.enum(['lunch', 'dinner']).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

const staffRecordsQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  mealType: z.enum(['lunch', 'dinner']).optional(),
  date: dateString.optional(),
});

const paymentListQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  status: z.enum(['pending', 'completed', 'failed', 'refunded']).optional(),
});

const auditQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  action: z.string().trim().max(80).optional(),
});

const knowledgeListQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const reportQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
});

const optionalText = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format').optional().or(z.literal(''));

const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(160),
  contactPerson: optionalText(140),
  phone,
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(160).optional().or(z.literal('')),
  address: optionalText(200),
  category: optionalText(120),
  notes: optionalText(500),
  active: z.coerce.boolean().optional(),
});

const supplierUpdateSchema = supplierSchema.partial();

const stockCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(120),
  description: optionalText(255),
});

const stockItemSchema = z.object({
  name: z.string().trim().min(2, 'Item name is required').max(160),
  sku: z
    .string()
    .trim()
    .min(2, 'Stock code is required')
    .max(60)
    .regex(/^[A-Za-z0-9/_-]+$/, 'Stock code contains invalid characters'),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  unit: z.string().trim().min(1).max(30).default('kg'),
  quantity: z.coerce.number().min(0).max(9999999).optional(),
  reorderLevel: z.coerce.number().min(0).max(9999999).default(0),
  unitCost: z.coerce.number().min(0).max(99999999).default(0),
  location: optionalText(120),
  expiryDate: optionalDate,
  notes: optionalText(500),
  active: z.coerce.boolean().optional(),
});

const stockItemUpdateSchema = stockItemSchema.partial();

const stockMovementSchema = z.object({
  itemId: z.coerce.number().int().positive('Select an item'),
  movementType: z.enum(['in', 'out', 'adjustment', 'waste']),
  quantity: z.coerce.number().positive('Quantity must be greater than zero').max(9999999),
  unitCost: z.coerce.number().min(0).max(99999999).optional(),
  expiryDate: optionalDate,
  reference: optionalText(120),
  reason: optionalText(255),
});

const purchaseItemSchema = z.object({
  itemId: z.coerce.number().int().positive('Select an item'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero').max(9999999),
  unitCost: z.coerce.number().min(0).max(99999999).default(0),
  expiryDate: optionalDate,
});

const purchaseSchema = z.object({
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  invoiceNumber: optionalText(80),
  purchaseDate: dateString,
  status: z.enum(['pending', 'received', 'cancelled']).default('received'),
  notes: optionalText(500),
  items: z.array(purchaseItemSchema).min(1, 'Add at least one item to the purchase'),
});

const purchaseStatusSchema = z.object({
  status: z.enum(['pending', 'received', 'cancelled']),
});

const consumptionRuleSchema = z.object({
  mealType: z.enum(['lunch', 'dinner', 'all']),
  itemId: z.coerce.number().int().positive('Select an item'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero').max(99999),
  active: z.coerce.boolean().optional(),
});

const consumptionRuleUpdateSchema = consumptionRuleSchema.partial();

const stockListQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'in', 'low', 'out', 'expiring', 'expired']).optional(),
  sort: z.enum(['name', 'quantity', 'value', 'expiry']).optional(),
});

const movementQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  itemId: z.coerce.number().int().positive().optional(),
  type: z.enum(['in', 'out', 'adjustment', 'waste', 'consumption']).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

const purchaseQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().max(120).optional(),
  status: z.enum(['pending', 'received', 'cancelled']).optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});

const stockReportQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  categoryId: z.coerce.number().int().positive().optional(),
});

const exportQuerySchema = z.object({
  type: z.enum(['inventory', 'movements', 'purchases', 'consumption']).default('inventory'),
  from: dateString.optional(),
  to: dateString.optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  updateProfileSchema,
  verifyMealSchema,
  verifyBackupMealSchema,
  askAiSchema,
  adminCreateStudentSchema,
  adminUpdateStudentSchema,
  adminCreateStaffSchema,
  adminUpdateStaffSchema,
  adminCreateStockManagerSchema,
  adminUpdateStockManagerSchema,
  resetPasswordSchema,
  packageSchema,
  packageUpdateSchema,
  paymentSchema,
  announcementSchema,
  announcementUpdateSchema,
  knowledgeSchema,
  knowledgeUpdateSchema,
  listQuerySchema,
  studentListQuerySchema,
  mealHistoryQuerySchema,
  staffRecordsQuerySchema,
  paymentListQuerySchema,
  auditQuerySchema,
  knowledgeListQuerySchema,
  idParamSchema,
  reportQuerySchema,
  supplierSchema,
  supplierUpdateSchema,
  stockCategorySchema,
  stockItemSchema,
  stockItemUpdateSchema,
  stockMovementSchema,
  purchaseItemSchema,
  purchaseSchema,
  purchaseStatusSchema,
  consumptionRuleSchema,
  consumptionRuleUpdateSchema,
  stockListQuerySchema,
  movementQuerySchema,
  purchaseQuerySchema,
  stockReportQuerySchema,
  exportQuerySchema,
};
