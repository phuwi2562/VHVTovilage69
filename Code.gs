const CONFIG = {
  SHEET_ID: '1OyR00HAGAlpgWJBleKGD8HZuAvRI1S7bvEzHchlWpwk',
  SESSION_HOURS: 12,
};

const SHEETS = {
  users: 'Users',
  houses: 'Houses',
  people: 'People',
  logs: 'Logs',
  visits: 'Visits',
  sessions: 'Sessions',
};

const VILLAGES = {
  '1': 'หมู่ 1 บ้านหัวสนาม',
  '2': 'หมู่ 2 บ้านคำเจริญ',
  '3': 'หมู่ 3 บ้านชัยศรี',
  '4': 'หมู่ 4 บ้านนาดี',
  '5': 'หมู่ 5 บ้านห้วยยาง',
  '6': 'หมู่ 6 บ้านห้วยม่วง',
  '7': 'หมู่ 7 บ้านคำใหญ่',
  '8': 'หมู่ 8 บ้านคำถาวร',
  '9': 'หมู่ 9 บ้านโพธิ์ทอง',
  '10': 'หมู่ 10 บ้านโคกป่ากุง',
  '11': 'หมู่ 11 บ้านคำใหญ่',
  '12': 'หมู่ 12 บ้านคำเจริญ',
};

const RESIDENCE_TYPES = [
  'มีชื่อในทะเบียนบ้านและอยู่จริง',
  'มีชื่อในทะเบียนบ้านแต่ตัวไม่อยู่',
  'ไม่มีชื่อในทะเบียนบ้านแต่ตัวอยู่จริง',
  'ย้ายออกนอกเขตแล้ว',
];

const AGE_GROUPS = [
  { key: 'early', label: 'วัยเด็กปฐมภูมิ' },
  { key: 'school', label: 'วัยเรียน' },
  { key: 'teen', label: 'วัยรุ่น' },
  { key: 'working', label: 'วัยทำงาน' },
  { key: 'elderly', label: 'วัยผู้สูงอายุ' },
];

const HEADERS = {
  Users: ['id', 'username', 'passwordHash', 'salt', 'prefix', 'firstName', 'lastName', 'phone', 'role', 'villageNo', 'status', 'approved', 'createdAt', 'updatedAt', 'lastLoginAt'],
  Houses: ['id', 'houseNo', 'villageNo', 'addressNote', 'lat', 'lng', 'createdBy', 'createdByName', 'createdAt', 'updatedAt'],
  People: ['id', 'houseId', 'houseNo', 'villageNo', 'nationalId', 'prefix', 'firstName', 'lastName', 'gender', 'birthDay', 'birthMonth', 'birthYearBE', 'age', 'chronicDisease', 'disabled', 'elderlyType', 'residenceType', 'updatedDate', 'reviewStatus', 'reviewNote', 'reviewedBy', 'reviewedAt', 'createdBy', 'createdByName', 'createdAt', 'updatedAt'],
  Logs: ['id', 'timestamp', 'userId', 'username', 'role', 'action', 'detail'],
  Visits: ['id', 'timestamp', 'userId', 'username', 'role', 'page', 'userAgent'],
  Sessions: ['token', 'userId', 'createdAt', 'expiresAt', 'userAgent'],
};

function doGet() {
  setup();
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('ระบบข้อมูลหลังคาเรือน ต.คำใหญ่')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function setup() {
  const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  Object.keys(SHEETS).forEach((key) => ensureSheet_(ss, SHEETS[key], HEADERS[SHEETS[key]]));
  seedAdmin_();
  return { ok: true };
}

function registerUser(payload) {
  setup();
  const data = sanitize_(payload);
  if (!data.username || !data.password || !data.firstName || !data.lastName) {
    throw new Error('กรุณากรอกข้อมูลสมัครใช้งานให้ครบ');
  }
  const users = table_(SHEETS.users);
  if (users.rows.some((u) => String(u.username).toLowerCase() === String(data.username).toLowerCase())) {
    throw new Error('ชื่อผู้ใช้นี้มีอยู่แล้ว');
  }
  const salt = uuid_();
  const now = now_();
  users.sheet.appendRow([
    uuid_(),
    data.username,
    hashPassword_(data.password, salt),
    salt,
    data.prefix || '',
    data.firstName,
    data.lastName,
    data.phone || '',
    data.role === 'officer' ? 'officer' : 'vhv',
    data.villageNo || '',
    'pending',
    'FALSE',
    now,
    now,
    '',
  ]);
  logAction_(null, 'register', `สมัครใช้งาน ${data.username}`);
  return { ok: true, message: 'ส่งคำขอสมัครแล้ว กรุณารอผู้ดูแลอนุมัติ' };
}

function login(username, password, userAgent) {
  setup();
  const users = table_(SHEETS.users);
  const user = users.rows.find((u) => String(u.username).toLowerCase() === String(username).toLowerCase());
  if (!user || user.passwordHash !== hashPassword_(password, user.salt)) {
    throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }
  if (user.status !== 'active' || String(user.approved).toUpperCase() !== 'TRUE') {
    throw new Error('บัญชียังไม่พร้อมใช้งาน หรือถูกระงับ');
  }
  const token = uuid_() + uuid_();
  const now = new Date();
  const expires = new Date(now.getTime() + CONFIG.SESSION_HOURS * 60 * 60 * 1000);
  sheet_(SHEETS.sessions).appendRow([token, user.id, now.toISOString(), expires.toISOString(), userAgent || '']);
  updateRow_(SHEETS.users, 'id', user.id, { lastLoginAt: now_(), updatedAt: now_() });
  logAction_(user, 'login', 'เข้าสู่ระบบ');
  return { ok: true, token, user: publicUser_(user) };
}

function logout(token) {
  const user = getUserByToken_(token);
  deleteRows_(SHEETS.sessions, 'token', token);
  logAction_(user, 'logout', 'ออกจากระบบ');
  return { ok: true };
}

function getBootstrap(token) {
  const user = getUserByToken_(token);
  trackVisit(token, 'home', '');
  return {
    ok: true,
    user: publicUser_(user),
    villages: VILLAGES,
    dashboard: buildDashboard_(user),
    houses: visibleHouses_(user),
    users: canManage_(user) ? table_(SHEETS.users).rows.map(publicUser_) : [],
    logs: canManage_(user) ? recentRows_(SHEETS.logs, 80) : [],
    visits: canManage_(user) ? recentRows_(SHEETS.visits, 80) : [],
  };
}

function trackVisit(token, page, userAgent) {
  const user = safeUserByToken_(token);
  sheet_(SHEETS.visits).appendRow([uuid_(), now_(), user ? user.id : '', user ? user.username : '', user ? user.role : 'guest', page || 'home', userAgent || '']);
  return { ok: true };
}

function saveHouse(token, payload) {
  const user = getUserByToken_(token);
  const data = sanitize_(payload);
  if (!data.houseNo || !data.villageNo) throw new Error('กรุณาระบุบ้านเลขที่และหมู่บ้าน');
  if (!canEditVillage_(user, data.villageNo)) throw new Error('ไม่มีสิทธิ์บันทึกข้อมูลหมู่บ้านนี้');
  const now = now_();
  const existing = data.id ? rowBy_(SHEETS.houses, 'id', data.id) : null;
  if (existing && !canSeeRecord_(user, existing.createdBy)) throw new Error('ไม่มีสิทธิ์แก้ไขบ้านหลังนี้');
  const duplicate = table_(SHEETS.houses).rows.find((h) =>
    h.id !== data.id &&
    String(h.villageNo) === String(data.villageNo) &&
    normalizeHouseNo_(h.houseNo) === normalizeHouseNo_(data.houseNo)
  );
  if (duplicate) throw new Error(`บ้านเลขที่ ${data.houseNo} มีอยู่แล้วใน${VILLAGES[data.villageNo] || 'หมู่บ้านนี้'}`);
  const item = {
    id: existing ? existing.id : uuid_(),
    houseNo: data.houseNo,
    villageNo: data.villageNo,
    addressNote: data.addressNote || '',
    lat: data.lat || '',
    lng: data.lng || '',
    createdBy: existing ? existing.createdBy : user.id,
    createdByName: existing ? existing.createdByName : displayName_(user),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };
  upsert_(SHEETS.houses, 'id', item.id, item);
  updatePeopleHouse_(item.id, item.houseNo, item.villageNo);
  logAction_(user, existing ? 'update_house' : 'create_house', `${item.houseNo} ${VILLAGES[item.villageNo] || ''}`);
  return { ok: true, house: item, houses: visibleHouses_(user), dashboard: buildDashboard_(user) };
}

function deleteHouse(token, houseId) {
  const user = getUserByToken_(token);
  const house = rowBy_(SHEETS.houses, 'id', houseId);
  if (!house) throw new Error('ไม่พบบ้านเลขที่ที่ต้องการลบ');
  if (!canSeeRecord_(user, house.createdBy)) throw new Error('ไม่มีสิทธิ์ลบบ้านหลังนี้');
  const peopleCount = deleteRows_(SHEETS.people, 'houseId', houseId);
  deleteRows_(SHEETS.houses, 'id', houseId);
  logAction_(user, 'delete_house', `ลบบ้าน ${house.houseNo} ${VILLAGES[house.villageNo] || ''} พร้อมประชาชน ${peopleCount} คน`);
  return { ok: true, houses: visibleHouses_(user), dashboard: buildDashboard_(user), deletedPeople: peopleCount };
}

function savePerson(token, payload) {
  const user = getUserByToken_(token);
  const data = sanitize_(payload);
  const house = rowBy_(SHEETS.houses, 'id', data.houseId);
  if (!house) throw new Error('ไม่พบบ้านเลขที่ที่เลือก');
  if (!canSeeRecord_(user, house.createdBy)) throw new Error('ไม่มีสิทธิ์บันทึกคนในบ้านนี้');
  const nationalId = normalizeNationalId_(data.nationalId);
  if (nationalId && !validNationalId_(nationalId)) throw new Error('เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก');
  validateDuplicatePerson_(data, house, nationalId);
  const age = calculateAge_(data.birthDay, data.birthMonth, data.birthYearBE);
  const elderlyType = Number(age) >= 60 ? (data.elderlyType || '') : '';
  const now = now_();
  const existing = data.id ? rowBy_(SHEETS.people, 'id', data.id) : null;
  if (existing && !canSeeRecord_(user, existing.createdBy)) throw new Error('ไม่มีสิทธิ์แก้ไขข้อมูลประชาชนนี้');
  const item = {
    id: existing ? existing.id : uuid_(),
    houseId: house.id,
    houseNo: house.houseNo,
    villageNo: house.villageNo,
    nationalId,
    prefix: data.prefix || '',
    firstName: data.firstName || '',
    lastName: data.lastName || '',
    gender: data.gender || '',
    birthDay: data.birthDay || '',
    birthMonth: data.birthMonth || '',
    birthYearBE: data.birthYearBE || '',
    age,
    chronicDisease: data.chronicDisease || '',
    disabled: data.disabled || 'ไม่พิการ',
    elderlyType,
    residenceType: data.residenceType || '',
    updatedDate: data.updatedDate || todayThai_(),
    reviewStatus: existing ? (existing.reviewStatus || 'รอตรวจสอบ') : 'รอตรวจสอบ',
    reviewNote: existing ? (existing.reviewNote || '') : '',
    reviewedBy: existing ? (existing.reviewedBy || '') : '',
    reviewedAt: existing ? (existing.reviewedAt || '') : '',
    createdBy: existing ? existing.createdBy : user.id,
    createdByName: existing ? existing.createdByName : displayName_(user),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };
  upsert_(SHEETS.people, 'id', item.id, item);
  logAction_(user, existing ? 'update_person' : 'create_person', `${item.firstName} ${item.lastName} บ้าน ${item.houseNo}`);
  return { ok: true, person: item, people: peopleForHouse(token, item.houseId), dashboard: buildDashboard_(user) };
}

function updatePersonReview(token, personId, reviewStatus, reviewNote) {
  const user = getUserByToken_(token);
  if (!canManage_(user)) throw new Error('เฉพาะผู้ดูแลหรือเจ้าหน้าที่เท่านั้น');
  const allowed = ['รอตรวจสอบ', 'ตรวจแล้ว', 'ต้องแก้ไข'];
  if (allowed.indexOf(reviewStatus) < 0) throw new Error('สถานะตรวจสอบไม่ถูกต้อง');
  const person = rowBy_(SHEETS.people, 'id', personId);
  if (!person) throw new Error('ไม่พบข้อมูลประชาชน');
  updateRow_(SHEETS.people, 'id', personId, {
    reviewStatus,
    reviewNote: reviewNote || '',
    reviewedBy: displayName_(user),
    reviewedAt: now_(),
    updatedAt: now_(),
  });
  logAction_(user, 'review_person', `${person.firstName} ${person.lastName} -> ${reviewStatus}`);
  return { ok: true, people: peopleForHouse(token, person.houseId), dashboard: buildDashboard_(user) };
}

function deletePerson(token, personId) {
  const user = getUserByToken_(token);
  const person = rowBy_(SHEETS.people, 'id', personId);
  if (!person) throw new Error('ไม่พบข้อมูลประชาชนที่ต้องการลบ');
  if (!canSeeRecord_(user, person.createdBy)) throw new Error('ไม่มีสิทธิ์ลบข้อมูลประชาชนนี้');
  deleteRows_(SHEETS.people, 'id', personId);
  logAction_(user, 'delete_person', `ลบ ${person.firstName} ${person.lastName} บ้าน ${person.houseNo}`);
  return {
    ok: true,
    houseId: person.houseId,
    people: person.houseId ? peopleForHouse(token, person.houseId) : [],
    dashboard: buildDashboard_(user),
  };
}

function peopleForHouse(token, houseId) {
  const user = getUserByToken_(token);
  const house = rowBy_(SHEETS.houses, 'id', houseId);
  if (!house || !canSeeRecord_(user, house.createdBy)) throw new Error('ไม่มีสิทธิ์ดูข้อมูลบ้านนี้');
  return table_(SHEETS.people).rows.filter((p) => p.houseId === houseId && canSeeRecord_(user, p.createdBy));
}

function getDashboard(token) {
  const user = getUserByToken_(token);
  return { ok: true, dashboard: buildDashboard_(user) };
}

function getReportRows(token) {
  const user = getUserByToken_(token);
  const people = visiblePeople_(user);
  return { ok: true, rows: people, dashboard: buildDashboard_(user) };
}

function updateUserStatus(token, userId, status, approved, role) {
  const actor = getUserByToken_(token);
  if (!canManage_(actor)) throw new Error('เฉพาะผู้ดูแลหรือเจ้าหน้าที่เท่านั้น');
  const target = rowBy_(SHEETS.users, 'id', userId);
  if (!target) throw new Error('ไม่พบผู้ใช้งาน');
  const patch = { status: status || target.status, approved: approved ? 'TRUE' : 'FALSE', updatedAt: now_() };
  if (role) patch.role = role;
  updateRow_(SHEETS.users, 'id', userId, patch);
  logAction_(actor, 'update_user', `${target.username} -> ${patch.status}/${patch.approved}`);
  return { ok: true, users: table_(SHEETS.users).rows.map(publicUser_) };
}

function changePassword(token, oldPassword, newPassword) {
  const user = getUserByToken_(token);
  if (user.passwordHash !== hashPassword_(oldPassword, user.salt)) throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
  const salt = uuid_();
  updateRow_(SHEETS.users, 'id', user.id, { salt, passwordHash: hashPassword_(newPassword, salt), updatedAt: now_() });
  logAction_(user, 'change_password', 'เปลี่ยนรหัสผ่าน');
  return { ok: true };
}

function importDmUsersFromXlsx(token, fileName, base64, defaultPassword) {
  const actor = getUserByToken_(token);
  if (!canManage_(actor)) throw new Error('เฉพาะผู้ดูแลหรือเจ้าหน้าที่เท่านั้น');
  if (!base64) throw new Error('ไม่พบไฟล์ Users.xlsx ที่ต้องการนำเข้า');
  const rows = parseXlsxRows_(base64, fileName || 'Users.xlsx');
  const result = importDmUserRows_(actor, rows, defaultPassword || '123456');
  logAction_(actor, 'import_dm_users', `นำเข้าผู้ใช้จาก ${fileName || 'Users.xlsx'}: เพิ่ม ${result.created}, อัปเดต ${result.updated}, ข้าม ${result.skipped}`);
  return Object.assign({ ok: true, users: table_(SHEETS.users).rows.map(publicUser_) }, result);
}

function buildDashboard_(user) {
  const people = visiblePeople_(user);
  const visits = table_(SHEETS.visits).rows;
  const villageKeys = visibleVillageKeys_(user, people, visibleHouses_(user));
  const byVillage = villageKeys.map((no) => {
    const rows = people.filter((p) => String(p.villageNo) === no);
    return {
      villageNo: no,
      villageName: VILLAGES[no],
      total: rows.length,
      male: rows.filter((p) => p.gender === 'ชาย').length,
      female: rows.filter((p) => p.gender === 'หญิง').length,
      early: rows.filter((p) => ageGroup_(p.age) === 'early').length,
      school: rows.filter((p) => ageGroup_(p.age) === 'school').length,
      teen: rows.filter((p) => ageGroup_(p.age) === 'teen').length,
      working: rows.filter((p) => ageGroup_(p.age) === 'working').length,
      elderly: rows.filter((p) => ageGroup_(p.age) === 'elderly').length,
      residence: countResidence_(rows),
    };
  });
  const residenceByAgeGroup = AGE_GROUPS.map((group) => {
    const rows = people.filter((p) => ageGroup_(p.age) === group.key);
    return {
      key: group.key,
      label: group.label,
      total: rows.length,
      residence: countResidence_(rows),
    };
  });
  return {
    totals: {
      villages: villageKeys.length,
      houses: visibleHouses_(user).length,
      people: people.length,
      male: people.filter((p) => p.gender === 'ชาย').length,
      female: people.filter((p) => p.gender === 'หญิง').length,
      usersToday: visits.filter((v) => String(v.timestamp).slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
    },
    byVillage,
    residenceOverall: countResidence_(people),
    residenceByVillage: byVillage.map((v) => ({
      villageNo: v.villageNo,
      villageName: v.villageName,
      total: v.total,
      residence: v.residence,
    })),
    residenceByAgeGroup,
  };
}

function visibleVillageKeys_(user, people, houses) {
  if (canManage_(user)) return Object.keys(VILLAGES);
  const keys = {};
  if (user.villageNo) keys[String(user.villageNo)] = true;
  houses.forEach((h) => { if (h.villageNo) keys[String(h.villageNo)] = true; });
  people.forEach((p) => { if (p.villageNo) keys[String(p.villageNo)] = true; });
  return Object.keys(keys).filter((key) => VILLAGES[key]).sort((a, b) => Number(a) - Number(b));
}

function countResidence_(rows) {
  return RESIDENCE_TYPES.map((type) => ({
    type,
    count: rows.filter((p) => String(p.residenceType || '') === type).length,
  }));
}

function visibleHouses_(user) {
  return table_(SHEETS.houses).rows.filter((h) => canSeeRecord_(user, h.createdBy));
}

function visiblePeople_(user) {
  return table_(SHEETS.people).rows.filter((p) => canSeeRecord_(user, p.createdBy));
}

function canSeeRecord_(user, createdBy) {
  return canManage_(user) || user.id === createdBy;
}

function canEditVillage_(user, villageNo) {
  return canManage_(user) || String(user.villageNo) === String(villageNo);
}

function canManage_(user) {
  return user && (user.role === 'admin' || user.role === 'officer');
}

function getUserByToken_(token) {
  const user = safeUserByToken_(token);
  if (!user) throw new Error('กรุณาเข้าสู่ระบบใหม่');
  return user;
}

function safeUserByToken_(token) {
  if (!token) return null;
  const session = table_(SHEETS.sessions).rows.find((s) => s.token === token);
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) return null;
  return rowBy_(SHEETS.users, 'id', session.userId);
}

function seedAdmin_() {
  const users = table_(SHEETS.users);
  if (users.rows.length) return;
  const salt = uuid_();
  const now = now_();
  users.sheet.appendRow([
    uuid_(),
    'admin',
    hashPassword_('123456', salt),
    salt,
    'นาย/นาง/นางสาว',
    'ผู้ดูแล',
    'ระบบ',
    '',
    'admin',
    '',
    'active',
    'TRUE',
    now,
    now,
    '',
  ]);
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const currentColumns = Math.max(sh.getLastColumn(), headers.length);
  const first = sh.getRange(1, 1, 1, currentColumns).getValues()[0];
  if (first.join('') === '') {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  } else {
    const existing = first.map((h) => String(h || ''));
    const missing = headers.filter((h) => existing.indexOf(h) < 0);
    if (missing.length) {
      sh.getRange(1, existing.filter(Boolean).length + 1, 1, missing.length).setValues([missing]);
    }
  }
  return sh;
}

function sheet_(name) {
  return SpreadsheetApp.openById(CONFIG.SHEET_ID).getSheetByName(name);
}

function table_(name) {
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const headers = values[0] || [];
  const rows = values.slice(1).filter((r) => r.some((c) => c !== '')).map((r) => rowToObject_(headers, r));
  return { sheet: sh, headers, rows, values };
}

function rowToObject_(headers, row) {
  return headers.reduce((obj, h, i) => {
    obj[h] = row[i] instanceof Date ? row[i].toISOString() : String(row[i] ?? '');
    return obj;
  }, {});
}

function rowBy_(sheetName, key, value) {
  return table_(sheetName).rows.find((r) => String(r[key]) === String(value));
}

function upsert_(sheetName, key, value, obj) {
  const t = table_(sheetName);
  const idx = t.rows.findIndex((r) => String(r[key]) === String(value));
  const row = t.headers.map((h) => obj[h] ?? '');
  if (idx >= 0) {
    t.sheet.getRange(idx + 2, 1, 1, row.length).setValues([row]);
  } else {
    t.sheet.appendRow(row);
  }
}

function updateRow_(sheetName, key, value, patch) {
  const t = table_(sheetName);
  const idx = t.rows.findIndex((r) => String(r[key]) === String(value));
  if (idx < 0) throw new Error('ไม่พบข้อมูลที่ต้องการแก้ไข');
  const updated = Object.assign({}, t.rows[idx], patch);
  t.sheet.getRange(idx + 2, 1, 1, t.headers.length).setValues([t.headers.map((h) => updated[h] ?? '')]);
}

function deleteRows_(sheetName, key, value) {
  const t = table_(sheetName);
  let count = 0;
  for (let i = t.rows.length - 1; i >= 0; i--) {
    if (String(t.rows[i][key]) === String(value)) {
      t.sheet.deleteRow(i + 2);
      count++;
    }
  }
  return count;
}

function updatePeopleHouse_(houseId, houseNo, villageNo) {
  const t = table_(SHEETS.people);
  t.rows.forEach((p) => {
    if (p.houseId === houseId && (p.houseNo !== houseNo || p.villageNo !== villageNo)) {
      updateRow_(SHEETS.people, 'id', p.id, { houseNo, villageNo, updatedAt: now_() });
    }
  });
}

function recentRows_(sheetName, count) {
  return table_(sheetName).rows.slice(-count).reverse();
}

function logAction_(user, action, detail) {
  sheet_(SHEETS.logs).appendRow([uuid_(), now_(), user ? user.id : '', user ? user.username : 'guest', user ? user.role : 'guest', action, detail || '']);
}

function publicUser_(user) {
  return {
    id: user.id,
    username: user.username,
    prefix: user.prefix,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    villageNo: user.villageNo,
    status: user.status,
    approved: String(user.approved).toUpperCase() === 'TRUE',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
    displayName: displayName_(user),
  };
}

function displayName_(user) {
  return [user.prefix, user.firstName, user.lastName].filter(Boolean).join(' ');
}

function sanitize_(obj) {
  const out = {};
  Object.keys(obj || {}).forEach((key) => {
    out[key] = typeof obj[key] === 'string' ? obj[key].trim() : obj[key];
  });
  return out;
}

function calculateAge_(day, month, yearBE) {
  const y = Number(yearBE) - 543;
  const m = Number(month) - 1;
  const d = Number(day);
  if (!y || Number.isNaN(m) || !d) return '';
  const birth = new Date(y, m, d);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const beforeBirthday = today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  if (beforeBirthday) age--;
  return String(Math.max(age, 0));
}

function normalizeHouseNo_(houseNo) {
  return String(houseNo || '').replace(/\s+/g, '').toLowerCase();
}

function normalizeNationalId_(value) {
  return String(value || '').replace(/\D/g, '');
}

function validNationalId_(value) {
  return /^\d{13}$/.test(String(value || ''));
}

function validateDuplicatePerson_(data, house, nationalId) {
  const people = table_(SHEETS.people).rows;
  const currentId = data.id || '';
  if (nationalId) {
    const sameId = people.find((p) => p.id !== currentId && normalizeNationalId_(p.nationalId) === nationalId);
    if (sameId) throw new Error(`เลขบัตรประชาชนนี้มีอยู่แล้ว: ${sameId.firstName || ''} ${sameId.lastName || ''}`);
  }
  const firstName = normalizePersonText_(data.firstName);
  const lastName = normalizePersonText_(data.lastName);
  const birthKey = [data.birthDay, data.birthMonth, data.birthYearBE].map((v) => String(v || '').trim()).join('-');
  if (!firstName || !lastName || birthKey === '--') return;
  const duplicate = people.find((p) =>
    p.id !== currentId &&
    p.houseId === house.id &&
    normalizePersonText_(p.firstName) === firstName &&
    normalizePersonText_(p.lastName) === lastName &&
    [p.birthDay, p.birthMonth, p.birthYearBE].map((v) => String(v || '').trim()).join('-') === birthKey
  );
  if (duplicate) throw new Error('พบข้อมูลประชาชนซ้ำในบ้านเดียวกัน จากชื่อ-นามสกุลและวันเกิดเดียวกัน');
}

function normalizePersonText_(value) {
  return String(value || '').trim().replace(/\s+/g, '').toLowerCase();
}

function ageGroup_(age) {
  const n = Number(age);
  if (Number.isNaN(n)) return 'unknown';
  if (n <= 5) return 'early';
  if (n <= 12) return 'school';
  if (n <= 19) return 'teen';
  if (n <= 59) return 'working';
  return 'elderly';
}

function importDmUserRows_(actor, rows, defaultPassword) {
  const t = table_(SHEETS.users);
  const byUsername = {};
  const usedIds = {};
  t.rows.forEach((u) => {
    byUsername[String(u.username || '').toLowerCase()] = u;
    usedIds[String(u.id || '')] = true;
  });
  const now = now_();
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors = [];
  rows.forEach((row, index) => {
    const username = String(dmField_(row, ['Username', 'UserName', 'username']) || '').trim();
    if (!username) {
      skipped++;
      return;
    }
    const fullName = String(dmField_(row, ['FullName', 'Name', 'DisplayName']) || '').trim();
    const name = splitFullName_(fullName);
    const role = mapDmRole_(dmField_(row, ['Role', 'role']));
    const villageNo = normalizeVillageNo_(dmField_(row, ['Village', 'VillageNo', 'villageNo']));
    const active = dmTruthy_(dmField_(row, ['Active', 'active']));
    const statusText = String(dmField_(row, ['Status', 'status']) || '').toLowerCase();
    const approved = active && ['approved', 'active', '1', 'true', 'yes'].indexOf(statusText) >= 0;
    const status = active ? (approved ? 'active' : 'pending') : 'suspended';
    const existing = byUsername[username.toLowerCase()];
    const dmId = String(dmField_(row, ['UserID', 'UserId', 'id']) || '').trim();
    const id = existing ? existing.id : (dmId && !usedIds[dmId] ? dmId : uuid_());
    usedIds[id] = true;
    const item = {
      id,
      username,
      passwordHash: existing ? existing.passwordHash : '',
      salt: existing ? existing.salt : '',
      prefix: existing ? (existing.prefix || name.prefix) : name.prefix,
      firstName: name.firstName || (existing ? existing.firstName : username),
      lastName: name.lastName || (existing ? existing.lastName : ''),
      phone: String(dmField_(row, ['Phone', 'Tel', 'Mobile']) || '').trim(),
      role,
      villageNo,
      status,
      approved: approved ? 'TRUE' : 'FALSE',
      createdAt: existing ? existing.createdAt : (normalizeDateText_(dmField_(row, ['CreatedAt', 'createdAt'])) || now),
      updatedAt: now,
      lastLoginAt: normalizeDateText_(dmField_(row, ['LastLoginAt', 'lastLoginAt'])) || (existing ? existing.lastLoginAt : ''),
    };
    if (!existing) {
      const salt = uuid_();
      item.salt = salt;
      item.passwordHash = hashPassword_(String(defaultPassword || '123456'), salt);
      created++;
    } else {
      updated++;
    }
    try {
      upsert_(SHEETS.users, 'id', item.id, item);
    } catch (err) {
      skipped++;
      if (existing) updated--;
      else created--;
      errors.push(`แถว ${index + 2}: ${username} - ${err.message || err}`);
    }
  });
  return { created, updated, skipped, errors: errors.slice(0, 10), defaultPassword: String(defaultPassword || '123456') };
}

function parseXlsxRows_(base64, fileName) {
  const cleanBase64 = String(base64 || '').split(',').pop();
  const blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), 'application/zip', fileName || 'Users.xlsx');
  const files = Utilities.unzip(blob);
  const parts = {};
  files.forEach((file) => {
    parts[file.getName()] = file.getDataAsString('UTF-8');
  });
  const sheetName = parts['xl/worksheets/sheet1.xml'] ? 'xl/worksheets/sheet1.xml' : Object.keys(parts).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort()[0];
  if (!sheetName) throw new Error('ไม่พบ worksheet ในไฟล์ Excel');
  const sharedStrings = parseSharedStrings_(parts['xl/sharedStrings.xml'] || '');
  const matrix = parseWorksheetMatrix_(parts[sheetName], sharedStrings);
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => String(h || '').trim());
  return matrix.slice(1).filter((row) => row.some((cell) => cell !== '')).map((row) => {
    const obj = {};
    headers.forEach((header, index) => {
      if (header) obj[header] = row[index] || '';
    });
    return obj;
  });
}

function parseSharedStrings_(xml) {
  if (!xml) return [];
  const doc = XmlService.parse(xml);
  const root = doc.getRootElement();
  const ns = root.getNamespace();
  return root.getChildren('si', ns).map((si) => collectText_(si));
}

function parseWorksheetMatrix_(xml, sharedStrings) {
  const doc = XmlService.parse(xml);
  const root = doc.getRootElement();
  const ns = root.getNamespace();
  const sheetData = root.getChild('sheetData', ns);
  if (!sheetData) return [];
  const matrix = [];
  sheetData.getChildren('row', ns).forEach((rowEl) => {
    const rowIndex = Number(rowEl.getAttribute('r') ? rowEl.getAttribute('r').getValue() : matrix.length + 1) - 1;
    if (!matrix[rowIndex]) matrix[rowIndex] = [];
    rowEl.getChildren('c', ns).forEach((cell) => {
      const ref = cell.getAttribute('r') ? cell.getAttribute('r').getValue() : '';
      const colIndex = ref ? columnIndex_(ref.replace(/[0-9]/g, '')) : matrix[rowIndex].length;
      matrix[rowIndex][colIndex] = xlsxCellValue_(cell, ns, sharedStrings);
    });
  });
  const width = matrix.reduce((max, row) => Math.max(max, row ? row.length : 0), 0);
  return matrix.map((row) => {
    const out = row || [];
    while (out.length < width) out.push('');
    return out;
  });
}

function xlsxCellValue_(cell, ns, sharedStrings) {
  const type = cell.getAttribute('t') ? cell.getAttribute('t').getValue() : '';
  if (type === 'inlineStr') return collectText_(cell);
  const v = cell.getChild('v', ns);
  const raw = v ? v.getText() : '';
  if (type === 's') return sharedStrings[Number(raw)] || '';
  if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE';
  return raw;
}

function collectText_(el) {
  let text = el.getText() || '';
  el.getChildren().forEach((child) => {
    text += collectText_(child);
  });
  return text;
}

function columnIndex_(letters) {
  return String(letters || 'A').toUpperCase().split('').reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1;
}

function dmField_(row, keys) {
  for (let i = 0; i < keys.length; i++) {
    if (Object.prototype.hasOwnProperty.call(row, keys[i])) return row[keys[i]];
  }
  const lower = {};
  Object.keys(row || {}).forEach((key) => { lower[key.toLowerCase()] = row[key]; });
  for (let i = 0; i < keys.length; i++) {
    const found = lower[String(keys[i]).toLowerCase()];
    if (found !== undefined) return found;
  }
  return '';
}

function splitFullName_(fullName) {
  const text = String(fullName || '').trim().replace(/\s+/g, ' ');
  const prefixes = ['นาย', 'นางสาว', 'นาง', 'ด.ช.', 'ด.ญ.', 'ดร.', 'อสม.'];
  let prefix = '';
  let rest = text;
  prefixes.forEach((p) => {
    if (!prefix && rest.indexOf(p + ' ') === 0) {
      prefix = p;
      rest = rest.slice(p.length).trim();
    }
  });
  const parts = rest.split(' ').filter(Boolean);
  return {
    prefix,
    firstName: parts.shift() || rest || '',
    lastName: parts.join(' '),
  };
}

function mapDmRole_(role) {
  const r = String(role || '').toLowerCase().trim();
  if (r === 'admin') return 'admin';
  if (['staff', 'officer', 'viewer'].indexOf(r) >= 0) return 'officer';
  return 'vhv';
}

function normalizeVillageNo_(value) {
  const no = String(value || '').replace(/[^0-9]/g, '');
  return VILLAGES[no] ? no : '';
}

function dmTruthy_(value) {
  return ['true', '1', 'yes', 'y', 'active', 'approved'].indexOf(String(value || '').toLowerCase().trim()) >= 0;
}

function normalizeDateText_(value) {
  return value ? String(value).trim() : '';
}

function hashPassword_(password, salt) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, `${salt}:${password}`);
  return raw.map((b) => (`0${(b < 0 ? b + 256 : b).toString(16)}`).slice(-2)).join('');
}

function uuid_() {
  return Utilities.getUuid();
}

function now_() {
  return new Date().toISOString();
}

function todayThai_() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`;
}
