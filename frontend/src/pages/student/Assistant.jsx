import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Landmark,
  Library,
  MessageSquareText,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Alert, Badge, Button, Card, PageHeader } from '../../components/ui';
import { capitalize } from '../../utils/format';

const WELCOME = {
  en:
    'Hello! I am the UniMeal University Assistant. I answer using information approved by the university. Ask me about registration, tuition fees, timetables, examinations, campus services, meal cards, policies or announcements.',
  rw:
    'Muraho! Ndi umufasha wa UniMeal wa Kaminuza. Nsubiza nkoresheje amakuru yemewe na kaminuza. Mbaza ku bijyanye n’iyandikishwa, amafaranga y’ishuri, gahunda y’amasomo, ibizamini, serivisi z’ikigo, ikarita y’amafunguro, amabwiriza cyangwa amatangazo.',
};

const CATEGORY_ICONS = {
  Registration: GraduationCap,
  Fees: Wallet,
  Examinations: BookOpen,
  Timetables: CalendarDays,
  Academics: Landmark,
  'Campus Services': Building2,
  'Meal Card': UtensilsCrossed,
  Policies: ShieldCheck,
  FAQ: MessageSquareText,
  Announcements: Sparkles,
};

const OFFICES = [
  { name: "Registrar's Office", contact: 'registrar@ku.ac.rw' },
  { name: 'Finance Office', contact: 'finance@ku.ac.rw' },
  { name: 'Examination Office', contact: 'exams@ku.ac.rw' },
  { name: 'Student Affairs', contact: 'students@ku.ac.rw' },
  { name: 'ICT Helpdesk', contact: 'ict@ku.ac.rw' },
];

function messageId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function Assistant() {
  const { toast } = useToast();
  const [language, setLanguage] = useState('en');
  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'assistant', text: WELCOME.en, welcome: true },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    api
      .get('/ai/suggestions')
      .then((response) => {
        if (active) setSuggestions(response.data.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, sending]);

  async function send(questionText) {
    const question = (questionText ?? input).trim();
    if (!question || sending) return;
    setInput('');
    setMessages((current) => [...current, { id: messageId(), role: 'user', text: question }]);
    setSending(true);
    try {
      const response = await api.post('/ai/ask', { question, language });
      const result = response.data.data;
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: 'assistant',
          text: result.answer,
          matched: result.matched,
          category: result.category,
          officeName: result.officeName,
          officeContact: result.officeContact,
          sourceQuestion: result.sourceQuestion,
        },
      ]);
    } catch (requestError) {
      const message = getErrorMessage(requestError, 'The assistant is unavailable right now.');
      toast(message, 'error');
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: 'assistant',
          text: `${message} Please try again, or contact the Registrar's Office at registrar@ku.ac.rw.`,
          failed: true,
        },
      ]);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  function resetChat() {
    setMessages([{ id: messageId(), role: 'assistant', text: WELCOME[language], welcome: true }]);
    setInput('');
    inputRef.current?.focus();
  }

  function changeLanguage(next) {
    setLanguage(next);
    setMessages((current) => {
      if (current.length === 1) {
        return [{ ...current[0], text: WELCOME[next] }];
      }
      return current;
    });
  }

  const showSuggestions = suggestions.length > 0 && !messages.some((message) => message.role === 'user');

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="University information"
        title="AI Assistant"
        description="Get clear answers from university-approved information in English or Kinyarwanda."
        actions={
          <div className="inline-flex rounded-xl border border-navy-200 bg-white p-1" role="group" aria-label="Answer language">
            <button
              type="button"
              onClick={() => changeLanguage('en')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                language === 'en' ? 'bg-navy-900 text-white' : 'text-navy-500 hover:text-navy-800'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => changeLanguage('rw')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                language === 'rw' ? 'bg-navy-900 text-white' : 'text-navy-500 hover:text-navy-800'
              }`}
            >
              Kinyarwanda
            </button>
          </div>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
        <Card className="flex h-[calc(100vh-12rem)] min-h-[580px] flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-navy-100 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-3">
              <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400">
                <Bot className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
              </span>
              <div>
                <p className="text-sm font-semibold text-navy-900">UniMeal Assistant</p>
                <p className="text-[11px] text-emerald-600">Online · University-approved answers</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={resetChat} aria-label="Start a new conversation">
              <RotateCcw className="h-4 w-4" /> <span className="hidden sm:inline">New chat</span>
            </Button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-cream/40 px-4 py-5 scroll-thin sm:px-5">
            {messages.map((message) => (
              <div key={message.id} className={`flex gap-2.5 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {message.role === 'assistant' && (
                  <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-gold-400">
                    <Bot className="h-4 w-4" />
                  </span>
                )}
                <div className={`max-w-[88%] sm:max-w-[78%] ${message.role === 'user' ? 'order-first' : ''}`}>
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${
                      message.role === 'user'
                        ? 'rounded-br-md bg-navy-900 text-white'
                        : message.failed
                          ? 'rounded-bl-md border border-red-200 bg-red-50 text-red-900'
                          : 'rounded-bl-md border border-navy-100 bg-white text-navy-700'
                    }`}
                  >
                    <p className="whitespace-pre-line">{message.text}</p>
                    {message.role === 'assistant' && message.officeName && (
                      <div className="mt-3 rounded-xl border border-navy-100 bg-cream/70 px-3 py-2.5 text-[11px]">
                        <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-navy-500">
                          <Building2 className="h-3.5 w-3.5" />
                          {message.matched ? 'Responsible office' : 'Please contact'}
                        </p>
                        <p className="mt-1 font-semibold text-navy-800">{message.officeName}</p>
                        {message.officeContact && <p className="mt-0.5 text-navy-500">{message.officeContact}</p>}
                      </div>
                    )}
                    {message.role === 'assistant' && message.category && message.matched && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone="gold">{message.category}</Badge>
                        {message.sourceQuestion && (
                          <span className="text-[10px] font-medium text-navy-300">Approved knowledge entry</span>
                        )}
                      </div>
                    )}
                  </div>
                  {message.welcome && showSuggestions && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {suggestions.slice(0, 6).map((suggestion) => (
                        <button
                          key={suggestion.id}
                          type="button"
                          onClick={() => send(suggestion.question)}
                          className="flex items-start gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2.5 text-left text-xs font-medium text-navy-600 transition hover:border-navy-300 hover:text-navy-900"
                        >
                          <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-600" />
                          <span>{suggestion.question}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex gap-2.5">
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-gold-400">
                  <Bot className="h-4 w-4" />
                </span>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-navy-100 bg-white px-4 py-3 shadow-sm">
                  <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-navy-400" />
                  <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-navy-400" style={{ animationDelay: '150ms' }} />
                  <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-navy-400" style={{ animationDelay: '300ms' }} />
                  <span className="ml-1 text-[11px] text-navy-400">Checking approved information...</span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="border-t border-navy-100 bg-white p-3 sm:p-4">
            <div className="flex items-end gap-2">
              <div className="relative flex-1">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  maxLength={500}
                  placeholder={
                    language === 'en'
                      ? 'Ask about registration, fees, exams, timetable...'
                      : 'Baza ku kwiyandikisha, amafaranga, ibizamini...'
                  }
                  className="field-input max-h-32 min-h-[44px] resize-none py-3 pr-3"
                  aria-label="Your question"
                />
              </div>
              <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!input.trim() || sending} aria-label="Send question">
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-[10px] text-navy-400">
                Answers use approved university content. Verify important decisions with the responsible office.
              </p>
              <span className="text-[10px] font-medium text-navy-300">{input.length}/500</span>
            </div>
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-navy-500">I can help with</h2>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {Object.entries(CATEGORY_ICONS).map(([category, Icon]) => (
                <div
                  key={category}
                  className="flex items-center gap-2 rounded-xl border border-navy-100 bg-cream/60 px-2.5 py-2 text-[11px] font-semibold text-navy-600"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-gold-600" />
                  {category}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-navy-500" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-navy-500">University offices</h2>
            </div>
            <ul className="mt-3 divide-y divide-navy-50">
              {OFFICES.map((office) => (
                <li key={office.name} className="py-2.5 first:pt-1 last:pb-1">
                  <p className="text-xs font-semibold text-navy-700">{office.name}</p>
                  <p className="mt-0.5 text-[11px] text-navy-400">{office.contact}</p>
                </li>
              ))}
            </ul>
          </Card>

          <Alert tone="info" title="Not sure who to ask?">
            If I do not have a verified answer, I will direct you to the responsible office instead of guessing.
            You can also use the office directory above.
          </Alert>

          <div className="flex items-start gap-2 rounded-xl border border-navy-100 bg-white px-4 py-3 text-[11px] leading-5 text-navy-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            Never share personal passwords or meal QR codes in this chat.
          </div>
        </aside>
      </div>
    </div>
  );
}
