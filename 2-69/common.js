const $ = id => document.getElementById(id);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const round1 = n => Math.round(n * 10) / 10;
const thDate = d => /^\d{4}-\d\d-\d\d$/.test(d) ? d.slice(8) + '/' + d.slice(5,7) + '/' + (Number(d.slice(0,4)) + 543) : (d || '');

// ส่งแบบ POST + text/plain: รหัสไม่ติดไปใน URL และ Apps Script ไม่ต้องตอบ preflight
async function api(action, body){
  if (!window.WEB_APP_URL) throw new Error('ยังไม่ได้ใส่ WEB_APP_URL ในไฟล์ config.js');
  const res = await fetch(window.WEB_APP_URL, {
    method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action}, body || {}))
  });
  if (!res.ok) throw new Error('เชื่อมต่อไม่สำเร็จ');
  return res.json();
}
