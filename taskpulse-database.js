export async function initializeDatabase(db) {
  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, domain TEXT NOT NULL,
      pin TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL,
      job_title TEXT NOT NULL, location TEXT NOT NULL,
      employment_type TEXT NOT NULL, start_date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS registration_requests (
      rid TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
      phone TEXT NOT NULL, domain TEXT NOT NULL, job_title TEXT NOT NULL,
      location TEXT NOT NULL, employment_type TEXT NOT NULL, start_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending','Approved','Rejected')),
      emp_id TEXT REFERENCES employees(id)
    );
    CREATE TABLE IF NOT EXISTS daily_records (
      work_date TEXT NOT NULL, employee_id TEXT NOT NULL REFERENCES employees(id),
      selected_task_id TEXT, PRIMARY KEY(work_date, employee_id)
    );
    CREATE TABLE IF NOT EXISTS task_progress (
      work_date TEXT NOT NULL, employee_id TEXT NOT NULL, task_id TEXT NOT NULL,
      subtask_index INTEGER NOT NULL CHECK(subtask_index >= 0),
      PRIMARY KEY(work_date, employee_id, task_id, subtask_index),
      FOREIGN KEY(work_date, employee_id) REFERENCES daily_records(work_date, employee_id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY NOT NULL, message TEXT NOT NULL,
      posted_at TEXT NOT NULL, posted_by TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key TEXT PRIMARY KEY NOT NULL, setting_value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_requests_status ON registration_requests(status);
    CREATE INDEX IF NOT EXISTS idx_records_employee_date ON daily_records(employee_id, work_date);
  `);
}

export async function loadAppData(db) {
  const employees = await db.getAllAsync('SELECT id, name, domain, pin, email, phone, job_title AS jobTitle, location, employment_type AS employmentType, start_date AS startDate FROM employees ORDER BY name');
  const requests = await db.getAllAsync('SELECT rid, name, email, phone, domain, job_title AS jobTitle, location, employment_type AS employmentType, start_date AS startDate, status, emp_id AS empId FROM registration_requests ORDER BY rowid DESC');
  const days = await db.getAllAsync('SELECT work_date AS workDate, employee_id AS employeeId, selected_task_id AS selectedTaskId FROM daily_records');
  const progress = await db.getAllAsync('SELECT work_date AS workDate, employee_id AS employeeId, task_id AS taskId, subtask_index AS subtaskIndex FROM task_progress');
  const announcements = await db.getAllAsync('SELECT id, message, posted_at AS postedAt, posted_by AS postedBy FROM announcements ORDER BY posted_at DESC');
  const themeSetting = await db.getFirstAsync("SELECT setting_value AS value FROM app_settings WHERE setting_key='theme'");
  const records = {};
  for (const row of days) records[`${row.workDate}_${row.employeeId}`] = { selected: row.selectedTaskId, done: {} };
  for (const row of progress) {
    const record = records[`${row.workDate}_${row.employeeId}`];
    if (record) record.done[row.taskId] = [...(record.done[row.taskId] || []), row.subtaskIndex];
  }
  return { employees, requests, records, announcements, theme: themeSetting?.value || 'light' };
}

// Persist changed rows in one transaction. Every value uses bound parameters.
export async function saveAppData(db, data) {
  await db.withTransactionAsync(async () => {
    for (const e of data.employees) {
      await db.runAsync(`INSERT INTO employees(id,name,domain,pin,email,phone,job_title,location,employment_type,start_date)
        VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, domain=excluded.domain, pin=excluded.pin, email=excluded.email,
        phone=excluded.phone, job_title=excluded.job_title, location=excluded.location,
        employment_type=excluded.employment_type, start_date=excluded.start_date`,
      [e.id,e.name,e.domain,e.pin,e.email || '',e.phone || '',e.jobTitle || '',e.location || '',e.employmentType || 'Full-time',e.startDate || '']);
    }
    for (const r of data.requests) {
      await db.runAsync(`INSERT INTO registration_requests(rid,name,email,phone,domain,job_title,location,employment_type,start_date,status,emp_id)
        VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(rid) DO UPDATE SET
        name=excluded.name, email=excluded.email, phone=excluded.phone, domain=excluded.domain,
        job_title=excluded.job_title, location=excluded.location, employment_type=excluded.employment_type,
        start_date=excluded.start_date, status=excluded.status, emp_id=excluded.emp_id`,
      [r.rid,r.name,r.email,r.phone,r.domain,r.jobTitle || '',r.location || '',r.employmentType || 'Full-time',r.startDate || '',r.status,r.empId || null]);
    }
    for (const a of data.announcements || []) {
      await db.runAsync(`INSERT INTO announcements(id,message,posted_at,posted_by) VALUES(?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET message=excluded.message, posted_at=excluded.posted_at, posted_by=excluded.posted_by`,
      [a.id,a.message,a.postedAt,a.postedBy || 'Admin']);
    }
    await db.runAsync(`DELETE FROM announcements WHERE id NOT IN
      (SELECT id FROM announcements ORDER BY posted_at DESC LIMIT 30)`);
    await db.runAsync(`INSERT INTO app_settings(setting_key,setting_value) VALUES('theme',?)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value`, [data.theme || 'light']);
    for (const [key, record] of Object.entries(data.records)) {
      const splitAt = key.lastIndexOf('_');
      const workDate = key.slice(0, splitAt);
      const employeeId = key.slice(splitAt + 1);
      await db.runAsync(`INSERT INTO daily_records(work_date,employee_id,selected_task_id) VALUES(?,?,?)
        ON CONFLICT(work_date,employee_id) DO UPDATE SET selected_task_id=excluded.selected_task_id`,
      [workDate,employeeId,record.selected || null]);
      await db.runAsync('DELETE FROM task_progress WHERE work_date=? AND employee_id=?', [workDate,employeeId]);
      for (const [taskId, indexes] of Object.entries(record.done || {})) {
        for (const index of indexes) await db.runAsync('INSERT INTO task_progress(work_date,employee_id,task_id,subtask_index) VALUES(?,?,?,?)', [workDate,employeeId,taskId,index]);
      }
    }
  });
}
