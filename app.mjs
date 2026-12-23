import { plan } from './engine.mjs';

const get = id => document.getElementById(id);
const form = get('inputs');
const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
const money = cents => usd.format(cents / 100);
const dayName = new Intl.DateTimeFormat('en-US', {weekday:'short', timeZone:'UTC'});
let rows = [];
function element(name, text, cls='') {
  const el = document.createElement(name);
  el.textContent = text;
  el.className = cls;
  return el;
}
function reset() {
  rows = [];
  get('results').hidden = true;
  get('empty').hidden = false;
  get('error').textContent = '';
}
function calculate(example=false) {
  reset();
  const input = Object.fromEntries(new FormData(form));
  input.weekdays = form.elements.weekdays.checked;
  let p;
  try { p = plan(input); }
  catch (e) { get('error').textContent = e.message; return; }
  const {remaining, allocated, active, days, over, gap} = p;
  const spent = Math.round(Number(input.spent) * 100);
  const target = active ? Math.ceil(remaining / active) : 0;
  const count = active + (active === 1 ? ' active day' : ' active days');
  let label = 'Planned spend', amount = allocated;
  let story = 'The plan uses the remaining budget over ' + count + '.';
  if (over) {
    label = 'Already over budget'; amount = over;
    story = 'You’ve spent ' + money(spent) + '. No further spend is planned.';
  } else if (!remaining) {
    label = 'Remaining budget'; amount = 0;
    story = 'You’ve spent the full budget. No further spend is planned.';
  } else if (!active) {
    label = 'Unspent at end date'; amount = gap;
    story = 'Every day is excluded. Change the date range or allow more days.';
  } else if (gap) {
    label = 'Unspent at end date'; amount = gap;
    story = count + ' at ' + money(Number(input.cap) * 100) + ' use ' + money(allocated) +
      '. To fit the full budget into those days, the daily limit would need to be at least ' + money(target) + '.';
    if (active === 1) story = story.replace(' use ', ' uses ');
  } else {
    const low = Math.floor(allocated / active);
    const highDays = allocated % active;
    const describe = (n, cost) => n + (n === 1 ? ' day at ' : ' days at ') + money(cost);
    story += ' ' + (highDays ? describe(highDays, low + 1) + ', then ' : '') +
      describe(active - highDays, low) + '.';
  }
  get('metric').textContent = label;
  get('amount').textContent = money(amount);
  get('story').textContent = story;
  get('demo').hidden = !example;
  const keys=get('keys'), track=get('track');
  keys.replaceChildren(); track.replaceChildren();
  for (const [name, value, cls] of [['Spent',spent,'done'],['Planned',allocated,'scheduled'],['Unused',gap,'unused']]) {
    const key=element('span',name+' '+money(value));
    key.prepend(element('i','',cls));
    keys.append(key);
    if (value) {
      const part=element('span','',cls);
      part.style.flex=String(value);
      track.append(part);
    }
  }
  const body = document.querySelector('tbody');
  body.replaceChildren();
  rows = [['Date','Day','Status','Planned USD']];
  for (const {date, reason, amount} of days) {
    const name=dayName.format(new Date(date+'T00:00:00Z'));
    const row=element('tr','',reason==='Active'?'':'off');
    for (const value of [date,name,reason,money(amount)]) row.append(element('td',value));
    body.append(row);
    rows.push([date,name,reason,(amount/100).toFixed(2)]);
  }
  document.querySelector('.scroll').scrollTop=0;
  get('empty').hidden=true;
  get('results').hidden=false;
}
form.addEventListener('input',reset);
form.addEventListener('submit',e=>{
  e.preventDefault();
  calculate();
  if (rows.length) get('results').focus();
});
get('example').addEventListener('click',()=>{form.reset();calculate(true);get('results').focus()});
get('csv').addEventListener('click',()=>{
  if (!rows.length) return;
  const csv = rows.map(row=>row.join(',')).join('\r\n')+'\r\n';
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=element('a','');
  a.href=url; a.download='campaign-budget-'+rows[1][0]+'.csv';
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
});
calculate(true);
form.querySelector('.go').disabled = false;
