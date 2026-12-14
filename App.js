import React, { useContext, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, BackHandler, Share, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { initializeDatabase, loadAppData, saveAppData } from './taskpulse-database';

const ADMIN = { user: 'admin', password: 'admin123' }; // demo login
const DEADLINE_HOUR = 18; // 6 PM. Use 24 to remove the deadline.

// Predefined main tasks and sub tasks for each domain
const TASKS = {
  Frontend: [
    { id: 'f1', title: 'Build login screen', subs: ['Design layout', 'Add input fields', 'Validate inputs', 'Test on phone'] },
    { id: 'f2', title: 'Build dashboard', subs: ['Create cards', 'Show data list', 'Make it responsive'] },
  ],
  Backend: [
    { id: 'b1', title: 'Create user API', subs: ['Design database table', 'Write create endpoint', 'Write read endpoint', 'Handle errors'] },
    { id: 'b2', title: 'Add authentication', subs: ['Hash passwords', 'Create login endpoint', 'Protect routes'] },
  ],
  Testing: [
    { id: 't1', title: 'Test login module', subs: ['Write test cases', 'Run test cases', 'Report bugs', 'Retest fixes'] },
    { id: 't2', title: 'Test dashboard', subs: ['Check layout', 'Check data', 'Write test report'] },
  ],
  'UI/UX Design': [{ id: 'u1', title: 'Design onboarding flow', subs: ['Map user journey', 'Create wireframes', 'Build design system', 'Review accessibility'] }, { id: 'u2', title: 'Improve app usability', subs: ['Gather feedback', 'Audit key screens', 'Prototype improvements'] }],
  'Mobile Apps': [{ id: 'm1', title: 'Build mobile feature', subs: ['Plan screen states', 'Implement navigation', 'Connect device APIs', 'Test on device'] }, { id: 'm2', title: 'Polish release', subs: ['Fix layout issues', 'Optimize performance', 'Prepare release notes'] }],
  DevOps: [{ id: 'd1', title: 'Improve delivery pipeline', subs: ['Review build workflow', 'Add automated checks', 'Configure deployment', 'Document rollback'] }, { id: 'd2', title: 'Monitor service health', subs: ['Set up alerts', 'Review logs', 'Resolve incidents'] }],
  'Data Science': [{ id: 'ds1', title: 'Explore product data', subs: ['Define a question', 'Prepare dataset', 'Analyze patterns', 'Share findings'] }, { id: 'ds2', title: 'Build a model', subs: ['Prepare features', 'Train baseline', 'Evaluate results'] }],
  Product: [{ id: 'p1', title: 'Plan product update', subs: ['Review feedback', 'Prioritize opportunities', 'Write requirements', 'Align stakeholders'] }, { id: 'p2', title: 'Measure outcomes', subs: ['Choose success metrics', 'Review adoption', 'Share learnings'] }],
  'Quality Assurance': [{ id: 'q1', title: 'Run release checks', subs: ['Review test plan', 'Run regression suite', 'Log defects', 'Verify fixes'] }, { id: 'q2', title: 'Improve test coverage', subs: ['Find coverage gaps', 'Add test cases', 'Review results'] }],
};
const TASK_DETAILS = {
  f1: 'Create a responsive sign-in experience with clear validation, helpful error states, and accessible controls.',
  f2: 'Build the team dashboard with reusable cards, readable data summaries, and layouts that adapt to phone sizes.',
  b1: 'Design and implement a reliable user API with validated inputs, clear responses, and consistent error handling.',
  b2: 'Add secure sign-in with hashed credentials, token-based sessions, and protected endpoints.',
  t1: 'Verify the sign-in flow across valid, invalid, loading, and network failure scenarios; report reproducible defects.',
  t2: 'Check dashboard content, responsive layouts, empty states, and data accuracy, then summarize findings.',
  u1: 'Map the first-time user journey and create an accessible onboarding flow that communicates each next step.',
  u2: 'Use user feedback to identify friction points, prototype changes, and check the updated experience for clarity.',
  m1: 'Deliver a mobile feature that handles navigation, loading and error states, device behavior, and small screens.',
  m2: 'Prepare the release by resolving visual defects, checking performance, and documenting user-facing changes.',
  d1: 'Make delivery safer and repeatable by validating builds, automating checks, and documenting rollback steps.',
  d2: 'Improve service reliability with actionable alerts, regular log review, and a clear incident follow-up.',
  ds1: 'Turn a product question into a reproducible analysis and communicate the evidence and limitations clearly.',
  ds2: 'Build and evaluate a baseline model with documented features, metrics, and a reproducible workflow.',
  p1: 'Translate user and business needs into a prioritized product update with clear scope and acceptance criteria.',
  p2: 'Review adoption against agreed success measures and share outcomes, risks, and recommended next steps.',
  q1: 'Run release-critical checks, record clear defect steps, and verify fixes against the expected behavior.',
  q2: 'Identify high-risk coverage gaps and add focused tests that protect important user journeys.'
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateFromKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const isWorkday = (date) => date.getDay() !== 0 && date.getDay() !== 6;
const closed = () => new Date().getHours() >= DEADLINE_HOUR;
const percent = (task, record) => Math.round(((record?.done?.[task.id]?.length || 0) / task.subs.length) * 100);

// Present as soon as any one main task reaches 100% today
const summary = (emp, record) => {
  const list = TASKS[emp.domain];
  const full = list.find((t) => percent(t, record) === 100);
  const task = full || list.find((t) => t.id === record?.selected);
  return {
    task,
    pct: task ? percent(task, record) : 0,
    status: full ? 'Present' : closed() ? 'Absent' : 'Pending',
  };
};

const presentOn = (emp, key, records) => {
  const record = records[`${key}_${emp.id}`];
  return TASKS[emp.domain].some((task) => percent(task, record) === 100);
};
const attendanceForDay = (emp, key, records) => {
  const date = dateFromKey(key);
  if (emp.startDate && key < emp.startDate) return 'Before start';
  if (!isWorkday(date)) return 'Weekend';
  if (key > today()) return 'Future';
  if (presentOn(emp, key, records)) return 'Present';
  return key < today() || closed() ? 'Absent' : 'Pending';
};
const currentStreak = (emp, records) => {
  const nowKey = today();
  if (isWorkday(new Date()) && closed() && attendanceForDay(emp, nowKey, records) !== 'Present') return 0;
  let cursor = new Date();
  if (isWorkday(cursor) && attendanceForDay(emp, nowKey, records) !== 'Present') cursor.setDate(cursor.getDate() - 1);
  while (!isWorkday(cursor)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (true) {
    const key = dateKey(cursor);
    if (emp.startDate && key < emp.startDate) break;
    if (attendanceForDay(emp, key, records) !== 'Present') break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
};

const LIGHT = { primary: '#244B3D', dark: '#10251F', bg: '#F4F5EF', ink: '#17231F', muted: '#77817A', line: '#E4E8E0', white: '#FFFFFF', forest: '#244B3D', lime: '#B8F36B', field: '#F7F8F4', soft: '#F1F3EE', lineSoft: '#EEF0EB' };
const DARK = { primary: '#3F704F', dark: '#0A1712', bg: '#111A16', ink: '#EDF4EF', muted: '#A5B0A8', line: '#2D3A32', white: '#1B2720', forest: '#244B3D', lime: '#C8F59A', field: '#202D26', soft: '#26342B', lineSoft: '#2A382F' };
const ThemeContext = React.createContext(null);
const useTheme = () => useContext(ThemeContext);
const DOMAIN = { Frontend: ['#6B54D3', 'code-slash-outline'], Backend: ['#168A75', 'server-outline'], Testing: ['#D47732', 'bug-outline'], 'UI/UX Design': ['#C34F80', 'color-palette-outline'], 'Mobile Apps': ['#4775C8', 'phone-portrait-outline'], DevOps: ['#567A56', 'git-branch-outline'], 'Data Science': ['#B27A27', 'analytics-outline'], Product: ['#7C5CB8', 'cube-outline'], 'Quality Assurance': ['#288B91', 'checkmark-done-outline'] };
const TONE = { Present: ['#E4F5D6', '#326027'], Approved: ['#E4F5D6', '#326027'], Pending: ['#FFF0CA', '#89631C'], Absent: ['#FCE1DC', '#A3483D'], Rejected: ['#FCE1DC', '#A3483D'] };

const Button = ({ title, icon, onPress, color, outline, style }) => {
  const { C, s } = useTheme(); color = color || C.primary;
  return <TouchableOpacity activeOpacity={0.8} accessibilityRole="button" onPress={onPress}
    style={[s.button, { borderColor: color, backgroundColor: outline ? 'transparent' : color }, style]}>
    {!!icon && <Ionicons name={icon} size={18} color={outline ? color : '#fff'} />}
    <Text style={{ color: outline ? color : '#fff', fontWeight: '700' }}>{title}</Text>
  </TouchableOpacity>;
};
const Field = ({ label, icon, ...props }) => {
  const { C, s } = useTheme();
  return <View style={{ marginBottom: 12 }}>
    <Text style={s.label}>{label}</Text>
    <View style={s.field}><Ionicons name={icon} size={18} color={C.muted} /><TextInput placeholderTextColor={C.muted} {...props} style={s.input} /></View>
  </View>;
};
const Header = ({ title, sub, onBack, icon = 'arrow-back', children }) => {
  const { C, s, dark, toggleTheme } = useTheme();
  return <LinearGradient colors={[C.dark, '#1A3A30']} style={s.header}>
    {!!onBack && (
      <TouchableOpacity onPress={onBack} style={s.back} accessibilityLabel="Go back or sign out">
        <Ionicons name={icon} size={22} color="#fff" />
      </TouchableOpacity>
    )}
    <View style={s.brandline}><View style={s.brandIdentity}><View style={s.brandmark}><Ionicons name="pulse" size={15} color={C.dark} /></View><Text style={s.brand}>TASKPULSE  /  WORKSPACE</Text></View><TouchableOpacity onPress={toggleTheme} style={s.themeToggle}><Ionicons name={dark ? 'moon' : 'sunny'} size={15} color={C.lime} /><Text style={s.themeToggleText}>{dark ? 'Dark' : 'Light'}</Text><Ionicons name="swap-horizontal" size={13} color="#B7C8BE" /></TouchableOpacity></View>
    <Text style={s.title}>{title}</Text>
    <Text style={s.sub}>{sub}</Text>
    {children}
  </LinearGradient>;
};
const Bar = ({ value, color }) => { const { s } = useTheme(); return <View style={s.track}><View style={{ width: `${value}%`, height: '100%', backgroundColor: color }} /></View>; };
const Badge = ({ value }) => { const { s } = useTheme(); return <Text style={[s.badge, { backgroundColor: TONE[value][0], color: TONE[value][1] }]}>{value}</Text>; };
const IconBox = ({ name, color }) => { const { s } = useTheme(); return <View style={[s.iconBox, { backgroundColor: color + '1A' }]}><Ionicons name={name} size={22} color={color} /></View>; };
const DomainPicker = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const { C, s } = useTheme();
  return <>
    <TouchableOpacity style={s.domainSelect} onPress={() => setOpen(true)}>
      <IconBox name={DOMAIN[value][1]} color={DOMAIN[value][0]} />
      <View style={{ flex: 1 }}><Text style={s.domainCaption}>SELECTED DOMAIN</Text><Text style={s.name}>{value}</Text></View>
      <Ionicons name="chevron-down" size={20} color={C.muted} />
    </TouchableOpacity>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={s.modalShade}><View style={s.domainSheet}>
        <View style={s.sheetHandle} />
        <View style={s.sheetHead}><View><Text style={s.sheetTitle}>Choose your domain</Text><Text style={s.muted}>Select the team that best fits your role.</Text></View><TouchableOpacity onPress={() => setOpen(false)} style={s.closeButton}><Ionicons name="close" size={20} color={C.ink} /></TouchableOpacity></View>
        <ScrollView contentContainerStyle={s.domainList}>
          {Object.keys(TASKS).map((domain) => { const [color, icon] = DOMAIN[domain]; const selected = value === domain; return <TouchableOpacity key={domain} onPress={() => { onChange(domain); setOpen(false); }} style={[s.domainOption, selected && { borderColor: color, backgroundColor: color + '0D' }]}>
            <IconBox name={icon} color={color} /><View style={{ flex: 1 }}><Text style={s.name}>{domain}</Text><Text style={s.muted}>{TASKS[domain].length} task tracks</Text></View><Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={selected ? color : '#C7CEC7'} />
          </TouchableOpacity>; })}
        </ScrollView>
      </View></View>
    </Modal>
  </>;
};
const Page = ({ header, children }) => { const { s } = useTheme(); return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 30 }}>{header}<View style={s.body}>{children}</View></ScrollView>; };

function AttendanceCalendar({ emp, records }) {
  const { C, s } = useTheme();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const offset = new Date(year, monthIndex, 1).getDay();
  const days = Array.from({ length: daysInMonth }, (_, i) => new Date(year, monthIndex, i + 1));
  const eligible = days.filter((day) => {
    const key = dateKey(day);
    return isWorkday(day) && (!emp.startDate || key >= emp.startDate) && (key < today() || (key === today() && closed()));
  });
  const present = eligible.filter((day) => presentOn(emp, dateKey(day), records)).length;
  const attendancePct = eligible.length ? Math.round((present / eligible.length) * 100) : 0;
  const cells = [...Array(offset).fill(null), ...days];
  return <View style={s.calendarCard}>
    <View style={s.calendarTop}><View><Text style={s.calendarEyebrow}>YOUR ATTENDANCE</Text><Text style={s.calendarTitle}>{attendancePct}% <Text style={s.calendarMeta}>this month · {present}/{eligible.length} days</Text></Text></View>
      <View style={s.streakPill}><Ionicons name="flame" size={15} color="#D47732" /><Text style={s.streakPillText}>{currentStreak(emp, records)} day streak</Text></View>
    </View>
    <View style={s.monthNav}><TouchableOpacity style={s.monthArrow} onPress={() => setMonth(new Date(year, monthIndex - 1, 1))}><Ionicons name="chevron-back" size={18} color={C.ink} /></TouchableOpacity><Text style={s.monthName}>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text><TouchableOpacity style={s.monthArrow} onPress={() => setMonth(new Date(year, monthIndex + 1, 1))}><Ionicons name="chevron-forward" size={18} color={C.ink} /></TouchableOpacity></View>
    <View style={s.calendarGrid}>{['S','M','T','W','T','F','S'].map((label, i) => <Text key={`${label}${i}`} style={s.weekLabel}>{label}</Text>)}</View>
    <View style={s.calendarGrid}>{cells.map((day, i) => {
      if (!day) return <View key={`blank${i}`} style={s.dayCell} />;
      const state = attendanceForDay(emp, dateKey(day), records);
      const tone = state === 'Present' ? s.dayPresent : state === 'Absent' ? s.dayAbsent : state === 'Pending' ? s.dayPending : null;
      return <View key={dateKey(day)} style={s.dayCell}><View style={[s.dayCircle, tone, dateKey(day) === today() && s.dayToday]}><Text style={[s.dayNumber, tone && s.dayNumberStrong, state === 'Before start' && s.dayInactive]}>{day.getDate()}</Text></View></View>;
    })}</View>
    <View style={s.legendRow}><View style={s.legendItem}><View style={[s.legendDot, s.dayPresent]} /><Text style={s.legendText}>Present</Text></View><View style={s.legendItem}><View style={[s.legendDot, s.dayAbsent]} /><Text style={s.legendText}>Absent</Text></View><View style={s.legendItem}><View style={[s.legendDot, s.dayPending]} /><Text style={s.legendText}>Today</Text></View></View>
  </View>;
}

const reviewCatalog = (data) => {
  const issues = [];
  const ids = new Set();
  Object.entries(TASKS).forEach(([domain, tasks]) => tasks.forEach((task) => {
    if (ids.has(task.id)) issues.push({ taskId: task.id, domain, message: 'Duplicate task ID.' });
    ids.add(task.id);
    if (!task.title?.trim()) issues.push({ taskId: task.id, domain, message: 'Task title is missing.' });
    if (!TASK_DETAILS[task.id]?.trim()) issues.push({ taskId: task.id, domain, message: 'Task brief is missing.' });
    if (!Array.isArray(task.subs) || task.subs.length === 0) issues.push({ taskId: task.id, domain, message: 'No checklist steps defined.' });
    const labels = new Set();
    (Array.isArray(task.subs) ? task.subs : []).forEach((label) => {
      const clean = (label || '').trim().toLowerCase();
      if (!clean) issues.push({ taskId: task.id, domain, message: 'A checklist step is blank.' });
      else if (labels.has(clean)) issues.push({ taskId: task.id, domain, message: `Duplicate checklist step: “${label}”.` });
      labels.add(clean);
    });
  }));
  for (const [recordKey, record] of Object.entries(data.records)) {
    const employeeId = recordKey.slice(recordKey.lastIndexOf('_') + 1);
    const employee = data.employees.find((item) => item.id === employeeId);
    if (!employee) continue;
    const allowed = TASKS[employee.domain] || [];
    if (record.selected && !allowed.some((task) => task.id === record.selected)) issues.push({ taskId: record.selected, domain: employee.domain, message: `Selected task does not belong to ${employee.domain}.` });
    for (const [taskId, indexes] of Object.entries(record.done || {})) {
      const task = allowed.find((item) => item.id === taskId);
      if (!task) issues.push({ taskId, domain: employee.domain, message: `Saved progress references an unknown task for ${employee.name}.` });
      else if (!Array.isArray(indexes) || indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= task.subs.length)) issues.push({ taskId, domain: employee.domain, message: `Saved checklist progress is outside the valid range for ${employee.name}.` });
    }
  }
  return issues;
};

function AnnouncementFeed({ announcements }) {
  const { C, s } = useTheme();
  const latest = (announcements || []).slice(0, 3);
  if (!latest.length) return <View style={s.noticeEmpty}><Ionicons name="megaphone-outline" size={20} color={C.muted} /><Text style={s.muted}>No team announcements yet.</Text></View>;
  return <View style={s.noticeList}>{latest.map((item, index) => <View key={item.id} style={s.noticeItem}>
    <View style={s.noticeIcon}><Ionicons name="megaphone" size={17} color={C.forest} /></View>
    <View style={{ flex: 1 }}><Text style={s.noticeMessage}>{item.message}</Text><Text style={s.noticeDate}>{new Date(item.postedAt).toLocaleString()}</Text></View>
    {index === 0 && <Text style={s.newTag}>NEW</Text>}
  </View>)}</View>;
}

function Guest({ data, setData, onLogin }) {
  const { C, s } = useTheme();
  const [page, setPage] = useState('home');
  const [f, setF] = useState({ domain: 'Frontend' });
  const set = (key) => (value) => setF((old) => ({ ...old, [key]: value }));
  const go = (next) => { setF({ domain: 'Frontend' }); setPage(next); };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page === 'home') return false;
      go('home');
      return true;
    });
    return () => sub.remove();
  }, [page]);

  const email = (f.email || '').trim().toLowerCase();
  const found = data.requests.find((r) => r.email === email && r.phone === f.phone);

  const register = () => {
    const name = (f.name || '').trim();
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || !/^\d{10}$/.test(f.phone || '') || !(f.jobTitle || '').trim() || !(f.location || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(f.startDate || ''))
      return Alert.alert('Complete your profile', 'Add your name, valid email, 10-digit phone, job title, location and joining date in YYYY-MM-DD format.');
    if (data.requests.some((r) => r.email === email && r.status !== 'Rejected'))
      return Alert.alert('Already registered', 'Use “Check application status”.');
    const request = { rid: Date.now().toString(), name, email, phone: f.phone, domain: f.domain, jobTitle: f.jobTitle.trim(), location: f.location.trim(), employmentType: f.employmentType || 'Full-time', startDate: f.startDate.trim(), status: 'Pending' };
    setData((d) => ({ ...d, requests: [...d.requests.filter((r) => r.email !== email), request] }));
    Alert.alert('Registration sent', 'The admin will review it. Check your status later.');
    go('home');
  };

  const login = () => {
    if (page === 'admin') {
      if ((f.id || '').trim() === ADMIN.user && f.pass === ADMIN.password) return onLogin({ admin: true });
    } else {
      const emp = data.employees.find((e) => e.id === (f.id || '').trim().toUpperCase() && e.pin === f.pass);
      if (emp) return onLogin({ id: emp.id });
    }
    Alert.alert('Invalid login', page === 'admin' ? 'Wrong username or password.'
      : 'Not registered or wrong PIN. Register first and wait for admin approval.');
  };

  if (page === 'home') {
    const options = [
      ['employee', 'person-outline', 'Employee sign in', 'Work on your tasks'],
      ['register', 'person-add-outline', 'New employee', 'Register your details'],
      ['status', 'time-outline', 'Application status', 'Get your login details'],
      ['admin', 'shield-checkmark-outline', 'Admin sign in', 'Review and track the team'],
    ];
    return (
      <Page header={<Header title="TaskPulse" sub="Tasks done. Attendance marked." />}>
        <View style={s.welcome}>
          <View style={s.welcomeTop}><Text style={s.eyebrow}>A CLEARER WAY TO WORK</Text><Ionicons name="sparkles" size={18} color={C.lime} /></View>
          <Text style={s.welcomeTitle}>Make today{'\n'}count.</Text>
          <Text style={s.welcomeCopy}>One focused task at a time. Your progress, all in one place.</Text>
          <View style={s.welcomeFoot}><View style={s.liveDot} /><Text style={s.liveText}>TEAM WORKSPACE  ·  READY</Text></View>
        </View>
        {options.map(([key, icon, title, text]) => (
          <TouchableOpacity key={key} style={[s.card, s.row]} onPress={() => go(key)}>
            <IconBox name={icon} color={C.primary} />
            <View style={{ flex: 1 }}><Text style={s.name}>{title}</Text><Text style={s.muted}>{text}</Text></View>
            <Ionicons name="chevron-forward" size={20} color={C.muted} />
          </TouchableOpacity>
        ))}
      </Page>
    );
  }

  const titles = { register: 'Register', status: 'Application status', employee: 'Employee sign in', admin: 'Admin sign in' };
  const contact = (
    <>
      <Field label="Email" icon="mail-outline" value={f.email || ''} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Phone number" icon="call-outline" value={f.phone || ''} onChangeText={set('phone')} keyboardType="number-pad" maxLength={10} />
    </>
  );
  return (
    <Page header={<Header title={titles[page]} sub="TaskPulse" onBack={() => go('home')} />}>
      <View style={s.card}>
        {page === 'register' && (
          <>
            <Field label="Full name" icon="person-outline" value={f.name || ''} onChangeText={set('name')} />
            {contact}
            <Field label="Job title" icon="briefcase-outline" placeholder="e.g. Product designer" value={f.jobTitle || ''} onChangeText={set('jobTitle')} />
            <Field label="Office / work location" icon="location-outline" placeholder="e.g. Bengaluru / Remote" value={f.location || ''} onChangeText={set('location')} />
            <Field label="Joining date" icon="calendar-outline" placeholder="YYYY-MM-DD" value={f.startDate || ''} onChangeText={set('startDate')} />
            <Text style={s.label}>Employment type</Text>
            <View style={s.typeRow}>{['Full-time', 'Part-time', 'Contract'].map((type) => <TouchableOpacity key={type} style={[s.typeChip, (f.employmentType || 'Full-time') === type && s.typeChipSelected]} onPress={() => set('employmentType')(type)}><Text style={[s.typeText, (f.employmentType || 'Full-time') === type && s.typeTextSelected]}>{type}</Text></TouchableOpacity>)}</View>
            <Text style={s.label}>Domain</Text>
            <DomainPicker value={f.domain} onChange={set('domain')} />
            <Button title="Submit for review" icon="send-outline" onPress={register} />
          </>
        )}
        {page === 'status' && (
          <>
            {contact}
            {!found ? (
              <Text style={s.muted}>
                {email && f.phone?.length === 10
                  ? 'Invalid: these details are not registered.'
                  : 'Enter the email and phone number you registered with.'}
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                <Badge value={found.status} />
                {found.status === 'Approved' && data.employees.filter((e) => e.id === found.empId).map((e) => (
                  <Text key={e.id} style={s.credentials}>Employee ID: {e.id}{'\n'}PIN: {e.pin}</Text>
                ))}
              </View>
            )}
          </>
        )}
        {(page === 'employee' || page === 'admin') && (
          <>
            <Field label={page === 'admin' ? 'Username' : 'Employee ID'} icon="id-card-outline" value={f.id || ''} onChangeText={set('id')} autoCapitalize="none" />
            <Field label={page === 'admin' ? 'Password' : 'PIN'} icon="lock-closed-outline" value={f.pass || ''} onChangeText={set('pass')} secureTextEntry />
            <Button title="Sign in" icon="log-in-outline" onPress={login} />
          </>
        )}
      </View>
    </Page>
  );
}

function Employee({ emp, record, records, announcements, save, logout }) {
  const { C, s } = useTheme();
  const { status, pct } = summary(emp, record);
  const task = TASKS[emp.domain].find((t) => t.id === record?.selected);
  const done = (task && record?.done?.[task.id]) || [];
  const [color, icon] = DOMAIN[emp.domain];
  const toggle = (i) => {
    if (closed()) return Alert.alert('Deadline over', 'Today’s tasks are locked.');
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    save({ ...record, done: { ...record.done, [task.id]: next } });
  };

  return (
    <Page header={
      <Header title={`Hello, ${emp.name}`} sub={`${emp.domain}, ${emp.id}`} onBack={logout} icon="log-out-outline">
        <Text style={s.big}>{pct}%</Text>
        <Bar value={pct} color="#FBBF24" />
        <View style={{ marginTop: 12 }}><Badge value={status} /></View>
      </Header>}>
      <View style={s.announcementsCard}><View style={s.noticeHeading}><View style={s.noticeHeadingIcon}><Ionicons name="megaphone" size={16} color={C.forest} /></View><View><Text style={s.heading}>Team announcements</Text><Text style={s.muted}>Updates from your admin</Text></View></View><AnnouncementFeed announcements={announcements} /></View>
      <AttendanceCalendar emp={emp} records={records} />
      <Text style={s.heading}>Today’s tasks</Text>
      {TASKS[emp.domain].map((t) => (
        <TouchableOpacity key={t.id} style={[s.card, t.id === task?.id && { borderColor: color, borderWidth: 2 }]}
          onPress={() => save({ done: {}, ...record, selected: t.id })}>
          <View style={s.row}>
            <IconBox name={icon} color={color} />
            <View style={{ flex: 1 }}><Text style={s.name}>{t.title}</Text><Text style={s.muted} numberOfLines={2}>{t.subs.length} steps · {TASK_DETAILS[t.id]}</Text></View>
            <Text style={[s.name, { color }]}>{percent(t, record)}%</Text>
          </View>
          <Bar value={percent(t, record)} color={color} />
        </TouchableOpacity>
      ))}
      {task && (
        <View style={s.card}>
          <Text style={s.heading}>{task.title}</Text>
          <Text style={s.taskBrief}>{TASK_DETAILS[task.id]}</Text>
          <Text style={s.checklistLabel}>DEFINITION OF DONE</Text>
          {task.subs.map((sub, i) => (
            <TouchableOpacity key={sub} style={[s.row, { paddingVertical: 10 }]} onPress={() => toggle(i)}
              accessibilityRole="checkbox" accessibilityState={{ checked: done.includes(i) }}>
              <Ionicons name={done.includes(i) ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={color} />
              <Text style={[s.subText, done.includes(i) && s.struck]}>{sub}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </Page>
  );
}

function Admin({ data, setData, logout }) {
  const { C, s } = useTheme();
  const [tab, setTab] = useState('Dashboard');
  const [noticeDraft, setNoticeDraft] = useState('');
  const rows = data.employees.map((e) => ({ ...e, ...summary(e, data.records[`${today()}_${e.id}`]), streak: currentStreak(e, data.records) }))
    .sort((a, b) => b.streak - a.streak || a.name.localeCompare(b.name));
  const pending = data.requests.filter((r) => r.status === 'Pending');
  const count = (v) => rows.filter((r) => r.status === v).length;
  const taskIssues = reviewCatalog(data);
  const postAnnouncement = () => {
    const message = noticeDraft.trim();
    if (!message) return Alert.alert('Write a notice', 'Enter a short announcement before posting.');
    if (message.length > 180) return Alert.alert('Notice is too long', 'Keep announcements under 180 characters.');
    const announcement = { id: Date.now().toString(), message, postedAt: new Date().toISOString(), postedBy: 'Admin' };
    setData((d) => ({ ...d, announcements: [announcement, ...(d.announcements || [])].slice(0, 30) }));
    setNoticeDraft('');
    Alert.alert('Announcement posted', 'Employees will see this notice when they sign in.');
  };

  const approve = (req) => {
    const number = Math.max(0, ...data.employees.map((e) => Number(e.id.slice(3)))) + 1;
    const id = 'EMP' + String(number).padStart(2, '0');
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    setData((d) => ({
      ...d,
      employees: [...d.employees, { id, pin, name: req.name, domain: req.domain, email: req.email, phone: req.phone, jobTitle: req.jobTitle, location: req.location, employmentType: req.employmentType, startDate: req.startDate }],
      requests: d.requests.map((r) => (r.rid === req.rid ? { ...r, status: 'Approved', empId: id } : r)),
    }));
    const message = `Hello ${req.name}, your TaskPulse login is ID ${id}, PIN ${pin}.`;
    Alert.alert('Approved', message, [{ text: 'Done' }, { text: 'Share', onPress: () => Share.share({ message }) }]);
  };
  const reject = (req) => Alert.alert('Reject this request?', req.name, [
    { text: 'Cancel' },
    { text: 'Reject', style: 'destructive', onPress: () => setData((d) => ({
      ...d, requests: d.requests.map((r) => (r.rid === req.rid ? { ...r, status: 'Rejected' } : r)) })) },
  ]);

  return (
    <View style={{ flex: 1 }}>
      <Page header={
        <Header title={{ Dashboard: 'Team dashboard', Requests: 'Registration requests', Announcements: 'Team announcements', 'Task review': 'Task quality review' }[tab]} sub={new Date().toDateString()} onBack={logout} icon="log-out-outline">
          <View style={s.chips}>
            {[['Present', count('Present')], ['Pending', count('Pending')], ['Absent', count('Absent')]].map(([label, n]) => (
              <View key={label} style={s.tile}><Text style={s.tileNumber}>{n}</Text><Text style={s.sub}>{label}</Text></View>
            ))}
          </View>
        </Header>}>
        {tab === 'Dashboard' && !rows.length && <Text style={s.muted}>No employees yet. Approve a request to add one.</Text>}
        {tab === 'Dashboard' && rows.length > 0 && <View style={s.card}>
          <View style={s.leaderTitleRow}><View><Text style={s.heading}>Consistency leaderboard</Text><Text style={s.muted}>Ranked by consecutive present workdays</Text></View><Ionicons name="trophy" size={22} color="#D29A32" /></View>
          {rows.slice(0, 5).map((r, i) => <View key={`rank-${r.id}`} style={[s.leaderRow, i === 0 && s.leaderFirst]}>
            <View style={[s.rankBubble, i === 0 && s.rankBubbleFirst]}><Text style={[s.rankText, i === 0 && s.rankTextFirst]}>{String(i + 1).padStart(2, '0')}</Text></View>
            <View style={{ flex: 1 }}><Text style={s.name}>{r.name}</Text><Text style={s.muted}>{r.domain}</Text></View>
            <View style={s.streakMetric}><Ionicons name="flame" size={15} color="#D47732" /><Text style={s.streakValue}>{r.streak}</Text><Text style={s.streakLabel}>days</Text></View>
          </View>)}
        </View>}
        {tab === 'Dashboard' && rows.map((r) => (
          <View key={r.id} style={s.card}>
            <View style={s.row}>
              <IconBox name={DOMAIN[r.domain][1]} color={DOMAIN[r.domain][0]} />
              <View style={{ flex: 1 }}><Text style={s.name}>{r.name}</Text><Text style={s.muted}>{r.domain}, {r.id} · {r.streak} day streak</Text></View>
              <Badge value={r.status} />
            </View>
            <Text style={s.muted}>{r.task ? `${r.task.title}: ${r.pct}%` : 'No task selected'}</Text>
            <Bar value={r.pct} color={DOMAIN[r.domain][0]} />
          </View>
        ))}
        {tab === 'Requests' && !pending.length && <Text style={s.muted}>No requests waiting. New registrations appear here.</Text>}
        {tab === 'Requests' && pending.map((r) => (
          <View key={r.rid} style={s.card}>
            <Text style={s.name}>{r.name}</Text>
            <Text style={s.muted}>{r.jobTitle} · {r.domain}{'\n'}{r.email} · {r.phone}{'\n'}{r.location} · {r.employmentType}{'\n'}Joining: {r.startDate}</Text>
            <View style={s.chips}>
              <Button title="Approve" icon="checkmark" color="#16A34A" onPress={() => approve(r)} style={{ flex: 1 }} />
              <Button title="Reject" icon="close" color="#DC2626" outline onPress={() => reject(r)} style={{ flex: 1 }} />
            </View>
          </View>
        ))}
        {tab === 'Announcements' && <View style={s.card}>
          <Text style={s.heading}>Post a team notice</Text><Text style={s.muted}>Employees see the latest notices after signing in.</Text>
          <TextInput value={noticeDraft} onChangeText={setNoticeDraft} maxLength={180} multiline placeholder="Write an update for the team…" placeholderTextColor={C.muted} style={s.announcementInput} />
          <Text style={s.charCount}>{noticeDraft.length}/180</Text>
          <Button title="Publish announcement" icon="megaphone-outline" onPress={postAnnouncement} />
          <Text style={[s.heading, { marginTop: 22 }]}>Posted notices</Text><AnnouncementFeed announcements={data.announcements} />
        </View>}
        {tab === 'Task review' && <View style={s.card}>
          <Text style={s.heading}>Task definition checks</Text><Text style={s.muted}>Checks titles, briefs, checklist steps, duplicate IDs, and saved progress references.</Text>
          {!taskIssues.length && <View style={s.reviewSuccess}><Ionicons name="checkmark-circle" size={20} color="#2F7A47" /><Text style={s.reviewSuccessText}>All task definitions and saved checklist references look valid.</Text></View>}
          {Object.entries(TASKS).map(([domain, tasks]) => <View key={domain} style={s.reviewDomain}><Text style={s.reviewDomainTitle}>{domain}</Text>{tasks.map((task) => {
            const issues = taskIssues.filter((item) => item.taskId === task.id);
            return <View key={task.id} style={s.reviewTask}><View style={{ flex: 1 }}><Text style={s.name}>{task.title || 'Untitled task'}</Text><Text style={s.muted}>{TASK_DETAILS[task.id] || 'Task brief missing'} · {(task.subs || []).length} checklist steps</Text>{issues.map((issue, index) => <Text key={`${task.id}-${index}`} style={s.issueText}>• {issue.message}</Text>)}</View><View style={[s.reviewBadge, issues.length ? s.reviewBadgeIssue : s.reviewBadgeReady]}><Ionicons name={issues.length ? 'warning' : 'checkmark-circle'} size={13} color={issues.length ? '#A3483D' : '#326A39'} /><Text style={[s.reviewBadgeText, issues.length ? s.issueText : s.readyText]}>{issues.length ? 'Review' : 'Ready'}</Text></View></View>;
          })}</View>)}
          {taskIssues.filter((item) => !Object.values(TASKS).flat().some((task) => task.id === item.taskId)).map((item, index) => <View key={`orphan-${index}`} style={s.reviewErrorBox}><Text style={s.issueText}>{item.message}</Text></View>)}
        </View>}
      </Page>
      <View style={s.tabs}>
        {[['Dashboard', 'grid-outline'], ['Requests', 'mail-unread-outline'], ['Announcements', 'megaphone-outline'], ['Task review', 'shield-checkmark-outline']].map(([name, icon]) => (
          <TouchableOpacity key={name} style={s.tab} onPress={() => setTab(name)}>
            <Ionicons name={icon} size={19} color={tab === name ? C.primary : C.muted} />
            <Text style={{ color: tab === name ? C.primary : C.muted, fontWeight: '700', fontSize: 9 }}>
              {name}{name === 'Requests' && pending.length ? ` (${pending.length})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function AppContent() {
  const db = useSQLiteContext();
  const [data, setData] = useState(null);
  const dataRef = React.useRef(null);
  const saveQueue = React.useRef(Promise.resolve());
  const [user, setUser] = useState(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    loadAppData(db)
      .then((loaded) => { dataRef.current = loaded; setData(loaded); })
      .catch(() => Alert.alert('Could not load data', 'Restart the app.'));
    const timer = setInterval(() => setTick((n) => n + 1), 15000); // refresh date and deadline
    return () => clearInterval(timer);
  }, [db]);

  const updateData = (update) => {
    const next = typeof update === 'function' ? update(dataRef.current) : update;
    dataRef.current = next;
    setData(next);
    saveQueue.current = saveQueue.current
      .then(() => saveAppData(db, next))
      .catch((error) => Alert.alert('Database save failed', error.message));
  };

  if (!data) return null;
  const dark = data.theme === 'dark';
  const palette = dark ? DARK : LIGHT;
  const ui = { dark, C: palette, s: makeStyles(palette), toggleTheme: () => updateData((d) => ({ ...d, theme: d.theme === 'dark' ? 'light' : 'dark' })) };
  const logout = () => setUser(null);
  const emp = user && data.employees.find((e) => e.id === user.id);
  const key = emp && `${today()}_${emp.id}`;

  return (
    <ThemeContext.Provider value={ui}>
    <SafeAreaProvider>
      <SafeAreaView style={ui.s.screen}>
        {!user ? <Guest data={data} setData={updateData} onLogin={setUser} />
          : user.admin ? <Admin data={data} setData={updateData} logout={logout} />
          : <Employee emp={emp} record={data.records[key]} records={data.records} announcements={data.announcements} logout={logout}
              save={(rec) => updateData((d) => ({ ...d, records: { ...d.records, [key]: rec } }))} />}
      </SafeAreaView>
    </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}

export default function App() {
  return <SQLiteProvider databaseName="taskpulse.db" onInit={initializeDatabase}><AppContent /></SQLiteProvider>;
}

const makeStyles = (C) => StyleSheet.create({
  domainSelect: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.field, marginTop: 5, marginBottom: 12 },
  domainCaption: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.1, marginBottom: 3 },
  modalShade: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#07130FCC' },
  domainSheet: { backgroundColor: C.bg, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%' },
  sheetHandle: { width: 42, height: 5, borderRadius: 4, backgroundColor: '#C9D0C9', alignSelf: 'center', marginBottom: 18 },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sheetTitle: { color: C.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  closeButton: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  domainList: { gap: 9, paddingBottom: 16 },
  domainOption: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: C.white, borderRadius: 18, borderWidth: 1.5, borderColor: C.line },
  typeRow: { flexDirection: 'row', gap: 7, marginTop: 3, marginBottom: 14 },
  typeChip: { flex: 1, paddingVertical: 11, paddingHorizontal: 5, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', backgroundColor: C.field },
  typeChipSelected: { backgroundColor: C.forest, borderColor: C.forest },
  typeText: { fontSize: 11, fontWeight: '700', color: C.muted },
  typeTextSelected: { color: '#FFFFFF' },
  announcementsCard: { backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 16 },
  noticeHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 11 },
  noticeHeadingIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#E4F5D6', alignItems: 'center', justifyContent: 'center' },
  noticeList: { gap: 9 },
  noticeItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.lineSoft },
  noticeIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
  noticeMessage: { color: C.ink, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  noticeDate: { color: C.muted, fontSize: 10, marginTop: 4 },
  newTag: { color: '#326A39', fontSize: 9, fontWeight: '900', letterSpacing: 0.7, backgroundColor: '#E4F5D6', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  noticeEmpty: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, borderTopWidth: 1, borderTopColor: C.lineSoft },
  taskBrief: { color: C.muted, fontSize: 13, lineHeight: 20, marginBottom: 13 },
  checklistLabel: { color: C.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginBottom: 5 },
  announcementInput: { minHeight: 100, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.field, color: C.ink, padding: 13, marginTop: 14, textAlignVertical: 'top' },
  charCount: { color: C.muted, textAlign: 'right', fontSize: 10, marginTop: 5 },
  reviewSuccess: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, marginTop: 14, borderRadius: 13, backgroundColor: '#E4F5D6' },
  reviewSuccessText: { color: '#326A39', fontSize: 12, fontWeight: '700', flex: 1 },
  reviewDomain: { marginTop: 16 },
  reviewDomainTitle: { color: C.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 6, textTransform: 'uppercase' },
  reviewTask: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: C.lineSoft },
  reviewBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 },
  reviewBadgeReady: { backgroundColor: '#E4F5D6' },
  reviewBadgeIssue: { backgroundColor: '#FCE1DC' },
  reviewBadgeText: { fontSize: 10, fontWeight: '800' },
  readyText: { color: '#326A39' },
  issueText: { color: '#A3483D', fontSize: 11, lineHeight: 16, marginTop: 4 },
  reviewErrorBox: { padding: 12, backgroundColor: '#FCE1DC', borderRadius: 13, marginTop: 13 },
  calendarCard: { backgroundColor: C.white, borderRadius: 22, padding: 17, borderWidth: 1, borderColor: C.line, marginBottom: 5, shadowColor: '#183326', shadowOpacity: 0.045, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  calendarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  calendarEyebrow: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  calendarTitle: { color: C.ink, fontSize: 25, fontWeight: '900', marginTop: 4 },
  calendarMeta: { color: C.muted, fontSize: 11, fontWeight: '600' },
  streakPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 20, backgroundColor: '#FFF0E4', paddingVertical: 8, paddingHorizontal: 10 },
  streakPillText: { color: '#9B5426', fontSize: 11, fontWeight: '800' },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 8 },
  monthArrow: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  monthName: { color: C.ink, fontSize: 15, fontWeight: '800' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekLabel: { width: '14.2857%', textAlign: 'center', color: C.muted, fontSize: 10, fontWeight: '800', paddingVertical: 7 },
  dayCell: { width: '14.2857%', height: 39, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dayNumber: { color: C.ink, fontSize: 12, fontWeight: '600' },
  dayNumberStrong: { color: '#28532E', fontWeight: '800' },
  dayInactive: { color: '#C5CCC5' },
  dayPresent: { backgroundColor: '#DDF1D4' },
  dayAbsent: { backgroundColor: '#F8DEDB' },
  dayPending: { backgroundColor: '#FFF0CA' },
  dayToday: { borderWidth: 1.5, borderColor: C.forest },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { color: C.muted, fontSize: 10, fontWeight: '600' },
  leaderTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.lineSoft },
  leaderFirst: { backgroundColor: C.field, marginHorizontal: -6, paddingHorizontal: 6, borderRadius: 13 },
  rankBubble: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  rankBubbleFirst: { backgroundColor: '#FFF0CA' },
  rankText: { color: C.muted, fontSize: 11, fontWeight: '900' },
  rankTextFirst: { color: '#91691D' },
  streakMetric: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streakValue: { color: C.ink, fontSize: 17, fontWeight: '900' },
  streakLabel: { color: C.muted, fontSize: 10, fontWeight: '700' },
  screen: { flex: 1, backgroundColor: C.bg },
  header: { paddingHorizontal: 22, paddingTop: 18, paddingBottom: 25, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  brandline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7, marginBottom: 17 },
  brandIdentity: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  themeToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 15, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: '#FFFFFF14', borderWidth: 1, borderColor: '#FFFFFF22' },
  themeToggleText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  brandmark: { width: 25, height: 25, borderRadius: 8, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#A9B9AF', fontSize: 10, fontWeight: '800', letterSpacing: 1.6 },
  back: { alignSelf: 'flex-start', padding: 9, marginBottom: 12, borderRadius: 12, backgroundColor: '#FFFFFF18' },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.7, color: '#fff' },
  sub: { color: '#B7C8BE', marginTop: 5, fontSize: 14 },
  big: { fontSize: 54, fontWeight: '900', color: C.lime, marginTop: 10, letterSpacing: -2 },
  body: { padding: 18, gap: 13 },
  welcome: { backgroundColor: C.forest, borderRadius: 24, padding: 21, marginBottom: 4, overflow: 'hidden' },
  welcomeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { color: '#B7C8BE', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  welcomeTitle: { fontSize: 35, lineHeight: 38, fontWeight: '800', letterSpacing: -1.2, color: '#fff', marginTop: 13 },
  welcomeCopy: { color: '#D0DDD5', fontSize: 14, lineHeight: 21, marginTop: 9, maxWidth: 260 },
  welcomeFoot: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 19 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.lime },
  liveText: { color: C.lime, fontSize: 9, fontWeight: '800', letterSpacing: 1.15 },
  card: { backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 17, shadowColor: '#183326', shadowOpacity: 0.045, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: C.ink, marginBottom: 8 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  muted: { color: C.muted, marginTop: 4, lineHeight: 20, fontSize: 13 },
  label: { fontWeight: '700', fontSize: 13, color: C.ink, marginBottom: 7 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.field, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 13 },
  input: { flex: 1, paddingVertical: 14, color: C.ink, fontSize: 15 },
  button: { flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 10, marginTop: 8 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 8 },
  track: { height: 7, borderRadius: 8, backgroundColor: '#E8ECE5', overflow: 'hidden', marginTop: 12 },
  badge: { alignSelf: 'flex-start', fontWeight: '800', fontSize: 11, letterSpacing: 0.3, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, overflow: 'hidden' },
  iconBox: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, alignItems: 'center', padding: 11, borderRadius: 16, backgroundColor: '#FFFFFF15' },
  tileNumber: { fontSize: 25, fontWeight: '900', color: '#fff' },
  credentials: { fontSize: 19, fontWeight: '800', color: C.ink, lineHeight: 30 },
  subText: { flex: 1, fontSize: 15, color: C.ink },
  struck: { color: C.muted, textDecorationLine: 'line-through' },
  tabs: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderColor: C.line, paddingTop: 7, paddingBottom: 5 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, gap: 3 },
});
