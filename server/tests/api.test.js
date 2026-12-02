import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-dms-test-'));
process.env.LEGAL_DMS_DATA_DIR = tempDir;
process.env.LEGAL_DMS_DB_PATH = path.join(tempDir, 'test.sqlite');

const { createApp } = await import('../index.js');

const app = createApp();
const server = app.listen(0);
const baseUrl = `http://127.0.0.1:${server.address().port}`;

test.after(() => {
  server.close();
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore Windows file lock cleanup if any
  }
});

async function apiJson(pathUrl, options = {}) {
  const res = await fetch(`${baseUrl}${pathUrl}`, options);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Advocate & Junior registration, role validation, email verification, and login', async () => {
  const gen = await apiJson('/api/auth/generate-password?length=18');
  assert.equal(gen.status, 200);
  assert.equal(gen.data.password.length, 18);

  const badEmail = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Adv. Test',
      email: 'test@yahoo.com',
      password: gen.data.password,
      role: 'Advocate',
    }),
  });
  assert.equal(badEmail.status, 400);

  const regAdv = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Adv. Kavya Rao',
      email: 'kavya.rao@gmail.com',
      password: gen.data.password,
      role: 'Advocate',
      officeName: 'Rao Legal Chambers',
    }),
  });
  assert.equal(regAdv.status, 201);
  assert.equal(regAdv.data.advocate.role, 'Advocate');
  assert.equal(regAdv.data.advocate.email_verified, 0);

  // Confirm email verification
  const verifyRes = await apiJson('/api/auth/verify-confirm', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${regAdv.data.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.advocate.email_verified, 1);

  // Role mismatch login blocked
  const mismatch = await apiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'kavya.rao@gmail.com',
      password: gen.data.password,
      role: 'Junior',
    }),
  });
  assert.equal(mismatch.status, 403);
});

test('Case lifecycle (close confirmation, reopen, preserve history), filename conversion, and global categories', async () => {
  const gen = await apiJson('/api/auth/generate-password');
  const reg = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Adv. Vikram Joshi',
      email: 'vikram.joshi@gmail.com',
      password: gen.data.password,
      role: 'Advocate',
      officeName: 'Joshi Chambers',
    }),
  });
  const token = reg.data.token;
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const clientRes = await apiJson('/api/clients', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ name: 'Meera Kapoor', phone: '9999988888' }),
  });
  const clientId = clientRes.data.client.id;

  const case1Res = await apiJson('/api/cases', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      case_title: 'Kapoor vs. Metro Builders',
      case_number: 'CS/101/2026',
      court: 'Delhi High Court',
      status: 'Active',
      case_type: 'Property',
      client_id: clientId,
    }),
  });
  const case1Id = case1Res.data.case.id;

  const case2Res = await apiJson('/api/cases', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      case_title: 'State vs. Verma',
      case_number: 'CR/55/2026',
      court: 'Sessions Court',
      status: 'Pending',
      case_type: 'Criminal',
    }),
  });
  const case2Id = case2Res.data.case.id;

  const cats1 = await apiJson('/api/documents/categories', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(cats1.data.categories.length, 9);

  const courtOrdersCat = cats1.data.categories.find((c) => c.name === 'Court Orders');
  const evidenceCat = cats1.data.categories.find((c) => c.name === 'Evidence');
  const contractsCat = cats1.data.categories.find((c) => c.name === 'Contracts');
  const statementsCat = cats1.data.categories.find((c) => c.name === 'Statements');

  for (const item of [
    { original: 'scan001.pdf', cat: courtOrdersCat, expected: 'Court_Order.pdf' },
    { original: 'image123.jpg', cat: evidenceCat, expected: 'Evidence.jpg' },
    { original: 'document01.pdf', cat: contractsCat, expected: 'Contract.pdf' },
    { original: 'file456.pdf', cat: statementsCat, expected: 'Statement.pdf' },
  ]) {
    const fd = new FormData();
    fd.append('file', new Blob(['legal content'], { type: 'application/pdf' }), item.original);
    fd.append('caseId', case1Id);
    fd.append('categoryId', item.cat.id);
    fd.append('uploadSource', 'mobile-pdf');
    const upRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    assert.equal(upRes.status, 201);
    const upData = await upRes.json();
    assert.equal(upData.document.converted_filename, item.expected);
    assert.equal(upData.document.original_filename, item.original);
  }

  // Global custom category
  const customCatRes = await apiJson('/api/documents/categories', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ name: 'Property Registration' }),
  });
  assert.equal(customCatRes.status, 201);

  const dupCatRes = await apiJson('/api/documents/categories', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ name: 'property registration' }),
  });
  assert.equal(dupCatRes.status, 409);

  const fd2 = new FormData();
  fd2.append('file', new Blob(['deed'], { type: 'application/pdf' }), 'deed_raw.pdf');
  fd2.append('caseId', case2Id);
  fd2.append('categoryId', customCatRes.data.category.id);
  const up2 = await fetch(`${baseUrl}/api/documents/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fd2,
  });
  assert.equal(up2.status, 201);
  assert.equal((await up2.json()).document.converted_filename, 'Property_Registration.pdf');

  // Closing case requires explicit confirmation
  const unconfirmedClose = await apiJson(`/api/cases/${case1Id}/close`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ confirmed: false, closure_date: '2026-12-01', closure_remarks: 'Done' }),
  });
  assert.equal(unconfirmedClose.status, 400);

  const confirmedClose = await apiJson(`/api/cases/${case1Id}/close`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      confirmed: true,
      closure_date: '2026-12-01',
      closure_remarks: 'Decree satisfied',
    }),
  });
  assert.equal(confirmedClose.status, 200);
  assert.equal(confirmedClose.data.case.status, 'Closed');

  // Reopen preserves documents and history
  const reopen = await apiJson(`/api/cases/${case1Id}/reopen`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      reopened_date: '2026-12-02',
      status: 'Active',
      remarks: 'Execution application filed',
    }),
  });
  assert.equal(reopen.status, 200);
  assert.equal(reopen.data.case.status, 'Active');

  const details = await apiJson(`/api/cases/${case1Id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(details.data.documents.length, 4);
  assert.ok(details.data.activityLogs.some((l) => l.action === 'Case Closed'));
  assert.ok(details.data.activityLogs.some((l) => l.action === 'Case Reopened'));
});

test('Junior Work sharing, granular permissions, private notes isolation, and revocation', async () => {
  const pw = (await apiJson('/api/auth/generate-password')).data.password;

  const juniorReg = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Junior Dev',
      email: 'junior.dev@gmail.com',
      password: pw,
      role: 'Junior',
    }),
  });
  const adv1Reg = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Advocate One',
      email: 'advocate1@gmail.com',
      password: pw,
      role: 'Advocate',
    }),
  });
  const adv2Reg = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Advocate Two',
      email: 'advocate2@gmail.com',
      password: pw,
      role: 'Advocate',
    }),
  });
  const adv3Reg = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Advocate Three',
      email: 'advocate3@gmail.com',
      password: pw,
      role: 'Advocate',
    }),
  });

  const jToken = juniorReg.data.token;
  const a1Token = adv1Reg.data.token;
  const a2Token = adv2Reg.data.token;
  const a3Token = adv3Reg.data.token;

  // Junior creates two cases: sharedCase and privateCase
  const sharedCaseRes = await apiJson('/api/cases', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      case_title: 'Shared Contract Dispute',
      case_number: 'CS/900/2026',
      court: 'Bombay High Court',
      status: 'Active',
    }),
  });
  const sharedCaseId = sharedCaseRes.data.case.id;

  const privateCaseRes = await apiJson('/api/cases', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      case_title: 'Unshared Junior Case',
      case_number: 'CS/901/2026',
      court: 'Pune Civil Court',
      status: 'Pending',
    }),
  });
  const privateCaseId = privateCaseRes.data.case.id;

  // Junior uploads a doc & adds a private note
  const jCats = await apiJson('/api/documents/categories', {
    headers: { Authorization: `Bearer ${jToken}` },
  });
  const fd = new FormData();
  fd.append('file', new Blob(['evidence'], { type: 'text/plain' }), 'raw_note.txt');
  fd.append('caseId', sharedCaseId);
  fd.append('categoryId', jCats.data.categories[0].id);
  const upDoc = await (
    await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jToken}` },
      body: fd,
    })
  ).json();
  const docId = upDoc.document.id;

  await apiJson(`/api/cases/${sharedCaseId}/notes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Junior Private Note',
      content: 'Should not leak to advocate',
      visibility: 'private',
    }),
  });

  // Share with Advocate 1 (read-only, NO download, NO upload, NO close)
  const share1 = await apiJson('/api/shares', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      caseId: sharedCaseId,
      advocateEmail: 'advocate1@gmail.com',
      permissions: {
        view_case: true,
        download_documents: false,
        add_notes: false,
        upload_documents: false,
        edit_case: false,
        add_hearings: false,
        manage_status: false,
        mark_closed: false,
      },
    }),
  });
  assert.equal(share1.status, 201);

  // Duplicate share prevented
  const dupShare = await apiJson('/api/shares', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ caseId: sharedCaseId, advocateEmail: 'advocate1@gmail.com' }),
  });
  assert.equal(dupShare.status, 409);

  // Share same case with Advocate 2 (with download + add_notes)
  const share2 = await apiJson('/api/shares', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      caseId: sharedCaseId,
      advocateEmail: 'advocate2@gmail.com',
      permissions: {
        view_case: true,
        download_documents: true,
        add_notes: true,
      },
    }),
  });
  assert.equal(share2.status, 201);

  // Advocate 1 sees sharedCase in Junior Work, NOT privateCase
  const jw1 = await apiJson('/api/shares/junior-work', {
    headers: { Authorization: `Bearer ${a1Token}` },
  });
  assert.equal(jw1.data.items.length, 1);
  assert.equal(jw1.data.items[0].id, sharedCaseId);

  const unsharedAttempt = await apiJson(`/api/cases/${privateCaseId}`, {
    headers: { Authorization: `Bearer ${a1Token}` },
  });
  assert.equal(unsharedAttempt.status, 404);

  // Advocate 3 has zero access
  const adv3Attempt = await apiJson(`/api/cases/${sharedCaseId}`, {
    headers: { Authorization: `Bearer ${a3Token}` },
  });
  assert.equal(adv3Attempt.status, 404);

  // Private note isolation
  const adv1Details = await apiJson(`/api/cases/${sharedCaseId}`, {
    headers: { Authorization: `Bearer ${a1Token}` },
  });
  assert.equal(adv1Details.data.notes.length, 0);

  // Advocate 1 cannot download document when download_documents=false
  const dl1 = await fetch(`${baseUrl}/api/documents/${docId}/download`, {
    headers: { Authorization: `Bearer ${a1Token}` },
  });
  assert.equal(dl1.status, 403);

  // Advocate 2 CAN download document
  const dl2 = await fetch(`${baseUrl}/api/documents/${docId}/download`, {
    headers: { Authorization: `Bearer ${a2Token}` },
  });
  assert.equal(dl2.status, 200);

  // Junior revokes Advocate 1 -> Advocate 1 loses access, Advocate 2 keeps access, original case intact
  const rev1 = await apiJson(`/api/shares/${share1.data.share.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${jToken}` },
  });
  assert.equal(rev1.status, 200);

  const adv1AfterRevoke = await apiJson(`/api/cases/${sharedCaseId}`, {
    headers: { Authorization: `Bearer ${a1Token}` },
  });
  assert.equal(adv1AfterRevoke.status, 404);

  const adv2AfterRevoke = await apiJson(`/api/cases/${sharedCaseId}`, {
    headers: { Authorization: `Bearer ${a2Token}` },
  });
  assert.equal(adv2AfterRevoke.status, 200);
});

test('Secure workspace backup export', async () => {
  const pw = (await apiJson('/api/auth/generate-password')).data.password;
  const adv = await apiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Adv. Backup',
      email: 'backup.adv@gmail.com',
      password: pw,
      role: 'Advocate',
    }),
  });
  const token = adv.data.token;

  const backupRes = await fetch(`${baseUrl}/api/dashboard/backup`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(backupRes.status, 200);
  const backupData = await backupRes.json();
  assert.equal(backupData.account.email, 'backup.adv@gmail.com');
});
