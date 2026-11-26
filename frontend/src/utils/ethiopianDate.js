const ETHIOPIAN_MONTHS_EN = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miazia',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagumen'
];

const ETHIOPIAN_MONTHS_AM = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜን'
];

const ETHIOPIAN_EPOCH_JDN = 1724221; // Meskerem 1, Year 1 EC

export const toEthiopianDate = (dateInput = new Date()) => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;

  const gYear = d.getFullYear();
  const gMonth = d.getMonth() + 1;
  const gDay = d.getDate();

  const a = Math.floor((14 - gMonth) / 12);
  const y = gYear + 4800 - a;
  const m = gMonth + 12 * a - 3;
  const jdn =
    gDay +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const daysSinceEpoch = jdn - ETHIOPIAN_EPOCH_JDN;
  const cycles = Math.floor(daysSinceEpoch / 1461);
  const r = ((daysSinceEpoch % 1461) + 1461) % 1461;

  let yearOffset = 0;
  let dayOfYear = r;
  if (r >= 1096) {
    yearOffset = 3;
    dayOfYear = r - 1096;
  } else if (r >= 730) {
    yearOffset = 2;
    dayOfYear = r - 730;
  } else if (r >= 365) {
    yearOffset = 1;
    dayOfYear = r - 365;
  }

  const year = 4 * cycles + yearOffset + 1;
  const month = Math.floor(dayOfYear / 30) + 1;
  const day = (dayOfYear % 30) + 1;

  const monthNameEn = ETHIOPIAN_MONTHS_EN[month - 1] || '';
  const monthNameAm = ETHIOPIAN_MONTHS_AM[month - 1] || '';

  return {
    year,
    month,
    day,
    monthNameEn,
    monthNameAm,
    formattedEn: `${monthNameEn} ${day}, ${year} EC`,
    formattedAm: `${monthNameAm} ${day}, ${year} ዓ.ም`
  };
};

export const formatEthiopianDate = (dateInput = new Date(), lang = 'en') => {
  const et = toEthiopianDate(dateInput);
  if (!et) return '';
  return lang === 'am' ? et.formattedAm : et.formattedEn;
};
