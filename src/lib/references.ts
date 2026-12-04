export const REFERENCES: [string, string | null][] = [
  [
    'Bagust A, Place M, Posnett JW. Dynamics of bed use in accommodating emergency admissions: stochastic simulation model. BMJ 1999;319:155–158. PMID 10406748.',
    'https://pubmed.ncbi.nlm.nih.gov/10406748/',
  ],
  [
    'Harrison GW, Shafer A, Mackay M. Modelling variability in hospital bed occupancy. Health Care Manag Sci 2005;8(4):325–334. PMID 16379415.',
    'https://pubmed.ncbi.nlm.nih.gov/16379415/',
  ],
  [
    'Marshall A, Vasilakis C, El-Darzi E. Length of stay-based patient flow models: recent developments and future directions. Health Care Manag Sci 2005;8(3):213–220. PMID 16134434.',
    'https://pubmed.ncbi.nlm.nih.gov/16134434/',
  ],
  ['Little JDC. A proof for the queuing formula L = λW. Operations Research 1961;9(3):383–387.', null],
  [
    'Feller W. An Introduction to Probability Theory and Its Applications, Vol II, 2nd ed. Wiley, 1971.',
    null,
  ],
  ['Law AM. Simulation Modeling and Analysis, 5th ed. McGraw-Hill, 2015.', null],
  [
    'Knuth DE. The Art of Computer Programming, Vol 2: Seminumerical Algorithms, 3rd ed. Addison-Wesley, 1997.',
    null,
  ],
  [
    'Box GEP, Muller ME. A note on the generation of random normal deviates. Ann Math Stat 1958;29(2):610–611.',
    null,
  ],
  [
    'NHS England. Integrated OPEL framework 2024 to 2026, Appendix B (occupancy bands ≤85 / >85–92 / >92–98 / >98%; NCTR ≤10 / >10–15 / >15–20 / >20%).',
    'https://www.england.nhs.uk/publication/integrated-opel-framework-2024-to-2026/',
  ],
  [
    'NHS England. Delivery plan for recovering urgent and emergency care services, January 2023 (92% occupancy ambition).',
    'https://www.england.nhs.uk/publication/delivery-plan-for-recovering-urgent-and-emergency-care-services/',
  ],
  [
    'NHS England. Acute discharge situation report.',
    'https://www.england.nhs.uk/statistics/statistical-work-areas/discharge-delays/acute-discharge-situation-report/',
  ],
  [
    'NHS England. Bed availability and occupancy (KH03).',
    'https://www.england.nhs.uk/statistics/statistical-work-areas/bed-availability-and-occupancy/',
  ],
];

export const LIMITATIONS = [
  'Synthetic demo figures until you calibrate. Not validated, and not for operational or clinical decisions. Backtest against your own bed states before relying on it.',
  'All G&A beds are treated as one pool, with no specialty, sex, side-room or acuity limits. Real pressure starts at lower occupancy than the model shows.',
  'One time step per day. Morning discharges, afternoon admission peaks and corridor care within a day are not modelled.',
  'Patients waiting in ED leave the queue at a fixed daily rate (treated and discharged, or transferred). Set it in Model settings.',
  'Deferred electives are rebooked after the forecast window.',
  'The size of each action is your assumption. The model shows what that size would do to flow, not whether it is achievable or staffed.',
  'Emergency demand of 30 or more a day uses a normal approximation to the Poisson distribution.',
];
