// Resident individuals with ordinary income only. Amounts are in rupees.
// Statutory references: Income-tax Act, 1961 (FY 2025-26 / AY 2026-27; incl. ss. 10, 16(ia), 87A, 115BAC, 207-211, 234A-234C, 288A, 288B),
// Income-tax Act, 2025 (Tax year 2026-27 onwards; incl. s. 516 rounding), Finance Act, 2025, and Finance Act, 2026.
const round10 = n => {
  const paiseDropped = Math.floor(Math.round(n * 100) / 100);
  const rem = paiseDropped % 10;
  return rem >= 5 ? paiseDropped + (10 - rem) : paiseDropped - rem;
};
const isRupee = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000000;
const isMoney = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100000000;

export function advanceSchedule(annualTax, credits, age, year) {
  if (!isMoney(annualTax) || !isRupee(credits)) throw Error('Enter valid TDS/TCS credits.');
  const historical = year === '2025-26';
  // Round net tax payable ONCE at the final balance (ignore paise first, then nearest ₹10).
  const net = round10(Math.max(0, Math.round((annualTax - credits) * 100) / 100));
  if (age !== 'under60') {
    return {
      net,
      historical,
      reason: 'Resident individuals aged 60 or above without business or professional income are generally exempt from advance tax.',
      rows: [],
    };
  }
  if (net < 10000) {
    return {
      net,
      historical,
      reason: 'Net estimated tax is below the ₹10,000 advance tax threshold.',
      rows: [],
    };
  }
  const start = Number(year.slice(0, 4));
  let previous = 0;
  const rows = [
    [`15 June ${start}`, 0.15],
    [`15 September ${start}`, 0.45],
    [`15 December ${start}`, 0.75],
    [`15 March ${start + 1}`, 1],
  ].map(([date, rate]) => {
    const cumulative = Math.ceil((net * Math.round(rate * 100)) / 100);
    const instalment = cumulative - previous;
    previous = cumulative;
    return { date, rate, cumulative, instalment };
  });
  return { net, historical, rows };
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

export function calculateTax({
  salary,
  other,
  oldSalaryExemptions = 0,
  newSalaryExemptions = 0,
  oldDeductions = 0,
  newDeductions = 0,
  age,
  year,
}) {
  if (
    !['2025-26', '2026-27'].includes(year) ||
    !['under60', '60to79', '80plus'].includes(age) ||
    ![salary, other, oldSalaryExemptions, newSalaryExemptions, oldDeductions, newDeductions].every(isRupee)
  ) {
    throw Error('Enter valid whole rupee amounts.');
  }
  if (oldSalaryExemptions > salary) {
    throw Error('Old regime salary exemptions cannot exceed gross salary.');
  }
  if (newSalaryExemptions > salary) {
    throw Error('New regime salary exemptions cannot exceed gross salary.');
  }

  // Apply eligible salary exemptions BEFORE computing applicable standard deduction.
  const oldNetSalary = salary - oldSalaryExemptions;
  const newNetSalary = salary - newSalaryExemptions;
  const oldStd = Math.min(oldNetSalary, 50000);
  const newStd = Math.min(newNetSalary, 75000);

  if (oldDeductions > oldNetSalary - oldStd + other) {
    throw Error('Old regime deductions exceed the income available after salary exemptions and standard deduction.');
  }
  if (newDeductions > newNetSalary - newStd + other) {
    throw Error('New regime deductions exceed the income available after salary exemptions and standard deduction.');
  }

  const oldBase = age === '80plus' ? 500000 : age === '60to79' ? 300000 : 250000;
  const oldIncome = round10(Math.max(0, oldNetSalary - oldStd + other - oldDeductions));
  const newIncome = round10(Math.max(0, newNetSalary - newStd + other - newDeductions));

  function result(income, salaryExemptions, standard, deductions, bands, modern) {
    if (income > 5000000) return null;
    const tax = slabTax(income, bands);
    const rebate = modern
      ? (income <= 1200000 ? Math.min(tax, 60000) : Math.max(0, tax - (income - 1200000)))
      : (income <= 500000 ? Math.min(tax, 12500) : 0);
    const net = tax - rebate;
    const cess = Math.round(net * 0.04 * 100) / 100;
    const unroundedTotal = Math.round((net + cess) * 100) / 100;
    return { income, salaryExemptions, standard, deductions, tax, rebate, cess, unroundedTotal, total: round10(unroundedTotal) };
  }

  return {
    old: result(oldIncome, oldSalaryExemptions, oldStd, oldDeductions, [[oldBase, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]], false),
    modern: result(newIncome, newSalaryExemptions, newStd, newDeductions, [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]], true),
  };
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('#tax-form');
  if (form) {
    if (new URLSearchParams(location.search).get('mode') === 'advance') {
      document.title = 'Advance Tax Calculator | Vidyarthi and Company';
      document.querySelector('main h1').textContent = 'Advance Tax Calculator';
      document.querySelector('main [aria-current="page"]').textContent = 'Advance Tax Calculator';
      document.querySelector('main .document-section h2').textContent = 'Estimate advance tax instalments';
    }
    const format = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(n));
    const output = document.querySelector('#tax-results');

    function update() {
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const values = {
        salary: Number(data.get('salary')),
        other: Number(data.get('other')),
        oldSalaryExemptions: Number(data.get('oldSalaryExemptions')),
        newSalaryExemptions: Number(data.get('newSalaryExemptions')),
        oldDeductions: Number(data.get('oldDeductions')),
        newDeductions: Number(data.get('newDeductions')),
        age: data.get('age'),
        year: data.get('year'),
      };
      const creditsByRegime = {
        old: Number(data.get('oldCredits')),
        modern: Number(data.get('newCredits')),
      };
      try {
        const result = calculateTax(values);
        output.replaceChildren();
        for (const [key, title] of [['old', 'Old regime'], ['modern', 'New regime']]) {
          const card = document.createElement('article');
          card.className = 'tax-result';
          const heading = document.createElement('h3');
          heading.textContent = title;
          card.append(heading);
          const r = result[key];
          if (!r) {
            const p = document.createElement('p');
            p.textContent = 'Outside calculator scope: taxable income exceeds ₹50 lakh. Surcharge, AMT and special-rate computations are not included.';
            card.append(p);
          } else {
            const total = document.createElement('p');
            total.className = 'tax-total';
            total.textContent = format(r.total);
            card.append(total);
            const dl = document.createElement('dl');
            const rows = [
              ['Eligible salary exemptions', r.salaryExemptions],
              ['Salary standard deduction', r.standard],
              ['Other eligible deductions', r.deductions],
              ['Taxable income (rounded to ₹10)', r.income],
              ['Tax before rebate', r.tax],
              ['Rebate / marginal relief', r.rebate],
              ['Health and education cess (4%)', r.cess],
              ['Monthly equivalent', r.total / 12],
            ];
            for (const [label, n] of rows) {
              const dt = document.createElement('dt');
              const dd = document.createElement('dd');
              dt.textContent = label;
              dd.textContent = format(n);
              dl.append(dt, dd);
            }
            card.append(dl);

            // Pass unrounded tax so final net tax payable is rounded ONCE (s. 288B / s. 516).
            const schedule = advanceSchedule(r.unroundedTotal, creditsByRegime[key], values.age, values.year);
            const advHeading = document.createElement('h4');
            advHeading.textContent = schedule.historical
              ? 'Advance tax estimate (historical FY 2025–26 schedule)'
              : 'Advance tax estimate';
            card.append(advHeading);

            const balance = document.createElement('p');
            balance.textContent = 'Estimated net tax after TDS/TCS (rounded to ₹10): ' + format(schedule.net);
            card.append(balance);

            if (schedule.reason) {
              const p = document.createElement('p');
              p.textContent = schedule.reason;
              card.append(p);
            }
            if (schedule.rows.length) {
              const table = document.createElement('table');
              table.className = 'advance-table';
              const caption = document.createElement('caption');
              caption.textContent = schedule.historical
                ? 'Historical schedule (FY 2025–26) — interest and late payments excluded'
                : 'Instalments assuming timely payment (interest and late payments excluded)';
              table.append(caption);
              const head = document.createElement('thead');
              const hr = document.createElement('tr');
              for (const text of ['Due date', 'Instalment', 'Cumulative']) {
                const th = document.createElement('th');
                th.scope = 'col';
                th.textContent = text;
                hr.append(th);
              }
              head.append(hr);
              table.append(head);
              const body = document.createElement('tbody');
              for (const row of schedule.rows) {
                const tr = document.createElement('tr');
                for (const value of [row.date, format(row.instalment), format(row.cumulative)]) {
                  const td = document.createElement('td');
                  td.textContent = value;
                  tr.append(td);
                }
                body.append(tr);
              }
              table.append(body);
              card.append(table);
            }
          }
          output.append(card);
        }
        output.hidden = false;
      } catch (e) {
        output.replaceChildren();
        output.hidden = true;
        document.querySelector('#tax-error').textContent = e.message;
        return;
      }
      document.querySelector('#tax-error').textContent = '';
    }

    form.addEventListener('submit', e => { e.preventDefault(); update(); });
    form.addEventListener('input', () => { output.hidden = true; document.querySelector('#tax-error').textContent = ''; });
    form.addEventListener('reset', () => { output.hidden = true; document.querySelector('#tax-error').textContent = ''; });
  }
}
