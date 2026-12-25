// Resident individuals with ordinary income only. Amounts are in rupees.
const round10 = n => Math.round(n / 10) * 10;
export function advanceSchedule(annualTax, credits, age, year) {
  if (!Number.isSafeInteger(credits) || credits < 0 || credits > 100000000) throw Error('Enter valid TDS/TCS credits.');
  const net = Math.max(0,annualTax-credits);
  if (age !== 'under60') return {net, reason:'Resident individuals aged 60 or above without business or professional income are generally exempt from advance tax.', rows:[]};
  if (net < 10000) return {net, reason:'Net estimated tax is below the ₹10,000 advance tax threshold.', rows:[]};
  const start = Number(year.slice(0,4));
  let previous = 0;
  const rows = [[`15 June ${start}`,.15],[`15 September ${start}`,.45],[`15 December ${start}`,.75],[`15 March ${start+1}`,1]].map(([date,rate])=>{
    const cumulative=Math.ceil(net*Math.round(rate*100)/100), instalment=cumulative-previous;
    previous=cumulative;
    return {date,rate,cumulative,instalment};
  });
  return {net,rows};
}
function slabTax(income, bands) {
  let tax = 0, lower = 0;
  for (const [upper, rate] of bands) {
    tax += Math.max(0, Math.min(income, upper) - lower) * rate;
    lower = upper;
    if (income <= upper) break;
  }
  return tax;
}
export function calculateTax({salary, other, oldDeductions, age, year}) {
  if (!['2025-26','2026-27'].includes(year) || !['under60','60to79','80plus'].includes(age) ||
      ![salary,other,oldDeductions].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000000)) throw Error('Enter valid whole rupee amounts.');
  if (oldDeductions > salary + other - Math.min(salary,50000)) throw Error('Old regime deductions exceed the income available after the standard deduction.');
  const oldBase = age === '80plus' ? 500000 : age === '60to79' ? 300000 : 250000;
  const oldStd = Math.min(salary,50000), newStd = Math.min(salary,75000);
  const oldIncome = round10(Math.max(0,salary + other - oldStd - oldDeductions));
  const newIncome = round10(Math.max(0,salary + other - newStd));
  function result(income, standard, deductions, bands, modern) {
    if (income > 5000000) return null;
    const tax = slabTax(income,bands);
    const rebate = modern ? (income <= 1200000 ? Math.min(tax,60000) : Math.max(0,tax-(income-1200000))) : (income <= 500000 ? Math.min(tax,12500) : 0);
    const net = tax-rebate, cess = net*.04;
    return {income,standard,deductions,tax,rebate,cess,total:round10(net+cess)};
  }
  return {
    old:result(oldIncome,oldStd,oldDeductions,[[oldBase,0],[500000,.05],[1000000,.2],[Infinity,.3]],false),
    modern:result(newIncome,newStd,0,[[400000,0],[800000,.05],[1200000,.1],[1600000,.15],[2000000,.2],[2400000,.25],[Infinity,.3]],true)
  };
}
if (typeof document !== 'undefined') {
  const form = document.querySelector('#tax-form');
  if (form) {
    if (new URLSearchParams(location.search).get('mode') === 'advance') {
      document.title='Advance Tax Calculator | Vidyarthi and Company';
      document.querySelector('main h1').textContent='Advance Tax Calculator';
      document.querySelector('main [aria-current="page"]').textContent='Advance Tax Calculator';
      document.querySelector('main .document-section h2').textContent='Estimate advance tax instalments';
    }
    const format = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(Math.round(n));
    const output = document.querySelector('#tax-results');
    function update() {
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const values = {salary:Number(data.get('salary')),other:Number(data.get('other')),oldDeductions:Number(data.get('deductions')),age:data.get('age'),year:data.get('year')};
      try {
        const result = calculateTax(values);
        const credits = Number(data.get('credits'));
        output.replaceChildren();
        for (const [key,title] of [['old','Old regime'],['modern','New regime']]) {
          const card = document.createElement('article'); card.className='tax-result';
          const heading = document.createElement('h3'); heading.textContent=title; card.append(heading);
          const r=result[key];
          if (!r) { const p=document.createElement('p'); p.textContent='Outside calculator scope: taxable income exceeds ₹50 lakh. Surcharge is not calculated.'; card.append(p); }
          else {
            const total=document.createElement('p'); total.className='tax-total'; total.textContent=format(r.total); card.append(total);
            const dl=document.createElement('dl');
            for(const [label,n] of [['Taxable income',r.income],['Salary standard deduction',r.standard],['Other old regime deductions',r.deductions],['Tax before rebate',r.tax],['Rebate / marginal relief',r.rebate],['Health and education cess',r.cess],['Monthly equivalent',r.total/12]]) {
              const dt=document.createElement('dt'),dd=document.createElement('dd'); dt.textContent=label; dd.textContent=format(n); dl.append(dt,dd);
            }
            card.append(dl);
            const schedule = advanceSchedule(r.total,credits,values.age,values.year);
            const title=document.createElement('h4'); title.textContent='Advance tax estimate'; card.append(title);
            const balance=document.createElement('p'); balance.textContent='Estimated tax after TDS/TCS: '+format(schedule.net); card.append(balance);
            if(schedule.reason) { const p=document.createElement('p'); p.textContent=schedule.reason; card.append(p); }
            if(schedule.rows.length) {
              const table=document.createElement('table'); table.className='advance-table';
              const caption=document.createElement('caption'); caption.textContent='Instalments assuming timely payment'; table.append(caption);
              const head=document.createElement('thead'),hr=document.createElement('tr');
              for(const text of ['Due date','Instalment','Cumulative']) { const th=document.createElement('th'); th.scope='col'; th.textContent=text; hr.append(th); }
              head.append(hr); table.append(head);
              const body=document.createElement('tbody');
              for(const row of schedule.rows) { const tr=document.createElement('tr'); for(const value of [row.date,format(row.instalment),format(row.cumulative)]) { const td=document.createElement('td'); td.textContent=value; tr.append(td); } body.append(tr); }
              table.append(body); card.append(table);
            }
          }
          output.append(card);
        }
        output.hidden=false;
      } catch(e) { output.replaceChildren(); output.hidden=true; document.querySelector('#tax-error').textContent=e.message; return; }
      document.querySelector('#tax-error').textContent='';
    }
    form.addEventListener('submit',e=>{e.preventDefault();update()});
    form.addEventListener('input',()=>{output.hidden=true; document.querySelector('#tax-error').textContent='';});
    form.addEventListener('reset',()=>{output.hidden=true; document.querySelector('#tax-error').textContent='';});
  }
}
