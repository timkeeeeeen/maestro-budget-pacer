// SPDX-License-Identifier: MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {plan} from './engine.mjs';

const fixture = {budget:'10.01', spent:'0', start:'2024-03-08', end:'2024-03-12',
  weekdays:true, cap:'', paused:''};
const run = changes => plan({...fixture, ...changes});

test('inclusive range, weekends, and earliest active days get the extra cents', () => {
  assert.deepEqual(run(), {
    remaining:1001, allocated:1001, gap:0, over:0, active:3,
    days:[
      {date:'2024-03-08', reason:'Active', amount:334},
      {date:'2024-03-09', reason:'Weekend', amount:0},
      {date:'2024-03-10', reason:'Weekend', amount:0},
      {date:'2024-03-11', reason:'Active', amount:334},
      {date:'2024-03-12', reason:'Active', amount:333}
    ]
  });
});

test('commas, spaces, newlines and duplicate pauses work, including a paused weekend', () => {
  const result = run({paused:'2024-03-09, 2024-03-08\n2024-03-08\t2024-03-11'});
  assert.deepEqual(result.days.map(d => d.reason), ['Paused','Paused','Weekend','Paused','Active']);
  assert.equal(result.active, 1);
  assert.equal(result.days.at(-1).amount, 1001);
});

test('daily cap leaves a visible funding gap', () => {
  const r = run({budget:'100.10', spent:'25.1', cap:'15.05'});
  assert.equal(r.remaining, 7500);
  assert.equal(r.allocated, 4515);
  assert.equal(r.gap, 2985);
  assert.deepEqual(r.days.map(d=>d.amount), [1505,0,0,1505,1505]);
});

test('one cent remains exact with optional fields omitted', () => {
  const r = plan({budget:'0.30', spent:'0.29', start:fixture.start, end:fixture.end});
  assert.deepEqual(r.days.map(d=>d.amount), [1,0,0,0,0]);
  assert.equal(r.active,5);
});

test('fully spent and overspent plans never schedule negative amounts', () => {
  for (const [spent, over] of [['10.01',0],['20.10',1009]]) {
    const r = run({spent});
    assert.equal(r.over,over);
    assert.equal(r.remaining + r.allocated + r.gap,0);
    assert.ok(r.days.every(d=>d.amount===0));
    assert.equal(r.active,3);
  }
});

test('weekends only or all paused leave the full balance as a gap', () => {
  for (const patch of [
    {start:'2024-03-09', end:'2024-03-10'},
    {paused:'2024-03-08 2024-03-11 2024-03-12'}
  ]) {
    const r = run(patch);
    assert.deepEqual([r.allocated,r.active,r.gap],[0,0,1001]);
    assert.ok(r.days.every(d=>d.amount===0));
  }
});

test('leap day, inclusive 366 days, maximum amounts and single-day boundary', () => {
  const leap = run({start:'2000-01-01',end:'2000-12-31',budget:'1000000000.00',cap:'1000000000',weekdays:false});
  assert.equal(leap.days.length,366);
  assert.equal(leap.days[59].date,'2000-02-29');
  assert.equal(leap.days.reduce((n,d)=>n+d.amount,0),100000000000);
  const single = run({start:'2099-12-31',end:'2099-12-31',weekdays:false,spent:'1000000000'});
  assert.equal(single.over,99999998999);
  assert.equal(single.days.length,1);
});

test('rejects malformed, signed, overly precise and out-of-range money', () => {
  for (const key of ['budget','spent','cap']) {
    for (const value of ['1.125','-1','+1','1e3','$10','2,000','1000000000.01','0.','1\n',' 1','abc','Infinity',1,null]) {
      assert.throws(()=>run({[key]:value}),/dollars|1,000,000,000/);
    }
  }
  for (const key of ['budget','cap']) assert.throws(()=>run({[key]:'0.00'}), /greater than zero/);
  for (const key of ['budget','spent']) assert.throws(()=>run({[key]:''}), /dollars/);
});

test('rejects invalid dates, excessive periods and pauses outside the window', () => {
  for (const key of ['start','end','paused']) {
    for (const value of ['1999-12-31','2100-01-01','2023-02-29','2024-02-30','2024-13-01','2024-1-1','2024-03-11T00:00Z']) {
      assert.throws(()=>run({[key]:value}), /YYYY-MM-DD|real date/);
    }
  }
  assert.throws(()=>run({end:'2024-03-07'}),/end date/);
  assert.throws(()=>run({start:'2000-01-01',end:'2001-01-01'}),/366 days/);
  for (const paused of ['2024-03-07','2024-03-13']) assert.throws(()=>run({paused}),/outside/);
  assert.throws(()=>run({weekdays:'false'}),/weekdays/);
  assert.throws(()=>run({paused:[]}),/paused dates/);
});

test('same dates across daylight saving transitions and opposite time zones', () => {
  const input = {...fixture, end:'2024-11-05',paused:'2024-03-11,2024-11-01'};
  const code = `import {plan} from ${JSON.stringify(new URL('./engine.mjs', import.meta.url).href)};
  console.log(JSON.stringify(plan(${JSON.stringify(input)})));`;
  for (const TZ of ['America/New_York','Pacific/Kiritimati','Pacific/Honolulu']) {
    const actual = execFileSync(process.execPath,['--input-type=module','-e',code],{env:{TZ},encoding:'utf8'});
    assert.deepEqual(JSON.parse(actual),plan(input));
  }
});

test('1,000 deterministic random plans preserve cents, caps, off days and order', () => {
  let seed=4557;
  function rand(n) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor((seed/4294967296)*n);
  }
  const dollars = n => Math.floor(n/100)+'.'+String(n%100).padStart(2,'0');
  for(let sample=0;sample<1000;sample++) {
    const start=Date.UTC(2000+rand(99),rand(12),1+rand(28));
    const count=1+rand(366);
    const dates=Array.from({length:count},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10));
    const pauses=new Set(dates.filter(()=>rand(9)===0));
    const weekdays=Boolean(rand(2));
    const budget=1+rand(100000000000), spent=rand(2)?rand(budget):rand(100000000001);
    const cap=rand(2)?1+rand(1000000000):null;
    const r=run({start:dates[0],end:dates.at(-1),budget:dollars(budget),spent:dollars(spent),cap:cap?dollars(cap):'',paused:[...pauses].join(','),weekdays});
    const active=[];
    assert.equal(r.days.length,count);
    for(const [i,d] of r.days.entries()) {
      assert.equal(d.date,dates[i]);
      const weekday=new Date(d.date+'T12:00:00Z').getUTCDay();
      const reason=pauses.has(d.date)?'Paused':weekdays && [0,6].includes(weekday)?'Weekend':'Active';
      assert.equal(d.reason,reason);
      assert.ok(Number.isSafeInteger(d.amount) && d.amount>=0 && (!cap || d.amount<=cap));
      if(reason==='Active') active.push(d.amount);
      else assert.equal(d.amount,0);
    }
    assert.equal(active.length,r.active);
    assert.equal(r.remaining,Math.max(0,budget-spent));
    assert.equal(r.over,Math.max(0,spent-budget));
    assert.equal(r.allocated,Math.min(r.remaining,active.length*(cap??budget)));
    assert.equal(r.allocated,active.reduce((a,b)=>a+b,0));
    assert.equal(r.allocated+r.gap,r.remaining);
    if(active.length)assert.ok(active[0]-active.at(-1)<=1 && active.every((x,i)=>!i||x<=active[i-1]));
  }
});
