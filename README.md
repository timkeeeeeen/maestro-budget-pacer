# Maestro Budget Pacer

[Plan the remaining days](https://timkeeeeeen.github.io/maestro-budget-pacer/) of a paid media campaign or import the small JavaScript module into a reporting script. Enter a total budget, what you’ve spent, and the dates you can still run ads. Set a daily limit to find out how much will go unused. Download the calendar as CSV.

## A campaign with a shortfall

Suppose you’ve spent $6,400 of a $10,000 budget. You have ten weekdays left and will pause for a holiday. That leaves nine active days. At $350 a day you can spend $3,150, so $450 will be left. To allocate the full $3,600, you would need room for $400 a day.

~~~js
import { plan } from './engine.mjs';

const p = plan({
  budget: '10000', spent: '6400', cap: '350',
  start: '2027-01-11', end: '2027-01-22',
  weekdays: true, paused: '2027-01-18'
});
console.log(p.active, p.allocated, p.gap); // 9, 315000, 45000
~~~

All output amounts are integer cents. Each row in `days` includes the date, reason and planned amount. `remaining` and `over` are nonnegative. `allocated + gap` equals `remaining`. Any extra cents go to earlier active dates.

Enter US dollar strings without commas, with up to two decimals and a maximum of $1 billion per field. Omit the cap or leave it blank for an unlimited plan. Dates are inclusive from 2000 through 2099, up to 366 days per plan. Set weekdays to true to skip weekends. Separate paused dates with spaces or commas. Duplicate dates count once. An explicit pause takes priority over a weekend.

Use the ad account’s calendar and exclude any days already included in the spend figure. Delivery can vary. The [LinkedIn budget guide](https://maestrogtm.com/linkedin-ads-cost/) explains how LinkedIn treats daily averages. This tool never changes campaign settings.

## Run locally

Use Node.js 22 or later and run `node --test engine.test.mjs`. No packages are required. To use the browser interface, run `python3 -m http.server 8000 --bind 127.0.0.1` from this folder and open http://127.0.0.1:8000/. The inputs stay in the browser tab. CSV exports include the daily amounts.

[Ask a question or suggest a change](https://github.com/timkeeeeeen/maestro-budget-pacer/discussions). Use fictional examples and leave out client data.

MIT license.
