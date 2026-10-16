import { HolidayItem } from './types';

/**
 * Curated Punjab Government and SGPC (Shiromani Gurdwara Parbandhak Committee) Official Holidays.
 * Covers official gazetted holidays, restricted observances, and sacred Gurpurabs.
 */

interface YearHolidayConfig {
  punjabGovt: { name: string; date: string; description?: string }[];
  sgpc: { name: string; date: string; description?: string }[];
}

const HOLIDAY_DATABASE: Record<number, YearHolidayConfig> = {
  2024: {
    punjabGovt: [
      { name: 'Republic Day', date: '2024-01-26', description: 'National Republic Day' },
      { name: 'Guru Ravidas Jayanti', date: '2024-02-24', description: 'Birth Anniversary of Guru Ravidas Ji' },
      { name: 'Maha Shivratri', date: '2024-03-08', description: 'Hindu Festival of Lord Shiva' },
      { name: 'Shahidi Diwas Bhagat Singh, Rajguru, Sukhdev', date: '2024-03-23', description: 'Martyrdom Day of Shaheed Bhagat Singh' },
      { name: 'Holi', date: '2024-03-25', description: 'Festival of Colors' },
      { name: 'Good Friday', date: '2024-03-29', description: 'Christian Holiday' },
      { name: 'Eid-ul-Fitr', date: '2024-04-11', description: 'Islamic Festival' },
      { name: 'Dr. B.R. Ambedkar Jayanti', date: '2024-04-14', description: 'Birth Anniversary of Dr. B.R. Ambedkar' },
      { name: 'Maharshi Parshuram Jayanti', date: '2024-05-10', description: 'Birth of Lord Parshuram' },
      { name: 'Eid-ul-Zuha (Bakrid)', date: '2024-06-17', description: 'Islamic Feast of Sacrifice' },
      { name: 'Muharram', date: '2024-07-17', description: 'Islamic New Year Observance' },
      { name: 'Independence Day', date: '2024-08-15', description: 'National Independence Day' },
      { name: 'Janmashtami', date: '2024-08-26', description: 'Birth Anniversary of Lord Krishna' },
      { name: 'Mahatma Gandhi Jayanti', date: '2024-10-02', description: 'Birth Anniversary of Father of Nation' },
      { name: 'Dussehra (Vijaya Dashami)', date: '2024-10-12', description: 'Hindu Festival' },
      { name: 'Maharishi Valmiki Jayanti', date: '2024-10-17', description: 'Birth Anniversary of Maharishi Valmiki' },
      { name: 'Diwali', date: '2024-10-31', description: 'Festival of Lights' },
      { name: 'Vishwakarma Day', date: '2024-11-01', description: 'Day of Lord Vishwakarma' },
      { name: 'Christmas Day', date: '2024-12-25', description: 'Birth of Jesus Christ' }
    ],
    sgpc: [
      { name: 'Parkash Purab Sri Guru Gobind Singh Ji', date: '2024-01-17', description: '10th Sikh Guru Parkash Purab' },
      { name: 'Maghi (Makar Sankranti - Muktsar Sahib)', date: '2024-01-14', description: 'Commemoration of 40 Mukte' },
      { name: 'Hola Mohalla (Sri Anandpur Sahib)', date: '2024-03-26', description: 'Historic Sikh Martial Gathering' },
      { name: 'Khalsa Saajna Diwas (Vaisakhi)', date: '2024-04-13', description: 'Creation of Khalsa Panth in 1699' },
      { name: 'Sirhind Fateh Diwas (Baba Banda Singh Bahadur)', date: '2024-05-14', description: 'Liberation of Sirhind' },
      { name: 'Shaheedi Diwas Sri Guru Arjan Dev Ji', date: '2024-06-10', description: '5th Sikh Guru Martyrdom Day' },
      { name: 'Miri Piri Diwas', date: '2024-07-09', description: 'Temporal and Spiritual Sovereignty of the Sikh Panth' },
      { name: 'Pehla Parkash Sri Guru Granth Sahib Ji', date: '2024-09-04', description: 'Installation of Adi Granth at Sri Harmandir Sahib' },
      { name: 'Bandi Chhor Divas', date: '2024-11-01', description: 'Release of Sri Guru Hargobind Sahib & 52 Kings' },
      { name: 'Parkash Purab Sri Guru Nanak Dev Ji', date: '2024-11-15', description: '1st Sikh Guru Parkash Purab' },
      { name: 'Shaheedi Diwas Sri Guru Tegh Bahadur Ji', date: '2024-12-06', description: '9th Sikh Guru Martyrdom for Religious Freedom' },
      { name: 'Shaheedi Diwas Vadde Sahibzade (Chamkaur)', date: '2024-12-22', description: 'Baba Ajit Singh & Baba Jujhar Singh Ji' },
      { name: 'Shaheedi Diwas Chhote Sahibzade (Fatehgarh Sahib)', date: '2024-12-26', description: 'Baba Zorawar Singh & Baba Fateh Singh Ji' },
      { name: 'Shaheedi Diwas Mata Gujri Ji', date: '2024-12-27', description: 'Commemoration at Fatehgarh Sahib' }
    ]
  },
  2025: {
    punjabGovt: [
      { name: 'Republic Day', date: '2025-01-26', description: 'National Republic Day' },
      { name: 'Guru Ravidas Jayanti', date: '2025-02-12', description: 'Birth Anniversary of Guru Ravidas Ji' },
      { name: 'Maha Shivratri', date: '2025-02-26', description: 'Hindu Festival of Lord Shiva' },
      { name: 'Holi', date: '2025-03-14', description: 'Festival of Colors' },
      { name: 'Shahidi Diwas Bhagat Singh, Rajguru, Sukhdev', date: '2025-03-23', description: 'Martyrdom Day of Shaheed Bhagat Singh' },
      { name: 'Eid-ul-Fitr', date: '2025-03-31', description: 'Islamic Festival' },
      { name: 'Dr. B.R. Ambedkar Jayanti', date: '2025-04-14', description: 'Birth Anniversary of Dr. B.R. Ambedkar' },
      { name: 'Good Friday', date: '2025-04-18', description: 'Christian Holiday' },
      { name: 'Maharshi Parshuram Jayanti', date: '2025-04-30', description: 'Birth of Lord Parshuram' },
      { name: 'Eid-ul-Zuha (Bakrid)', date: '2025-06-07', description: 'Islamic Feast of Sacrifice' },
      { name: 'Muharram', date: '2025-07-06', description: 'Islamic Observance' },
      { name: 'Independence Day', date: '2025-08-15', description: 'National Independence Day' },
      { name: 'Janmashtami', date: '2025-08-16', description: 'Birth Anniversary of Lord Krishna' },
      { name: 'Mahatma Gandhi Jayanti', date: '2025-10-02', description: 'Birth Anniversary of Father of Nation' },
      { name: 'Dussehra (Vijaya Dashami)', date: '2025-10-02', description: 'Hindu Festival' },
      { name: 'Maharishi Valmiki Jayanti', date: '2025-10-07', description: 'Birth Anniversary of Maharishi Valmiki' },
      { name: 'Diwali', date: '2025-10-20', description: 'Festival of Lights' },
      { name: 'Vishwakarma Day', date: '2025-10-21', description: 'Day of Lord Vishwakarma' },
      { name: 'Christmas Day', date: '2025-12-25', description: 'Birth of Jesus Christ' }
    ],
    sgpc: [
      { name: 'Parkash Purab Sri Guru Gobind Singh Ji', date: '2025-01-06', description: '10th Sikh Guru Parkash Purab' },
      { name: 'Maghi (Makar Sankranti - Muktsar Sahib)', date: '2025-01-14', description: 'Commemoration of 40 Mukte' },
      { name: 'Hola Mohalla (Sri Anandpur Sahib)', date: '2025-03-15', description: 'Historic Sikh Martial Gathering' },
      { name: 'Khalsa Saajna Diwas (Vaisakhi)', date: '2025-04-14', description: 'Creation of Khalsa Panth in 1699' },
      { name: 'Sirhind Fateh Diwas (Baba Banda Singh Bahadur)', date: '2025-05-14', description: 'Liberation of Sirhind' },
      { name: 'Shaheedi Diwas Sri Guru Arjan Dev Ji', date: '2025-05-30', description: '5th Sikh Guru Martyrdom Day' },
      { name: 'Miri Piri Diwas', date: '2025-07-09', description: 'Temporal and Spiritual Sovereignty of the Sikh Panth' },
      { name: 'Pehla Parkash Sri Guru Granth Sahib Ji', date: '2025-08-24', description: 'Installation of Adi Granth at Sri Harmandir Sahib' },
      { name: 'Bandi Chhor Divas', date: '2025-10-20', description: 'Release of Sri Guru Hargobind Sahib & 52 Kings' },
      { name: 'Parkash Purab Sri Guru Nanak Dev Ji', date: '2025-11-05', description: '1st Sikh Guru Parkash Purab' },
      { name: 'SGPC Foundation Day', date: '2025-11-15', description: 'Founding of SGPC Amritsar in 1920' },
      { name: 'Shaheedi Diwas Sri Guru Tegh Bahadur Ji', date: '2025-11-25', description: '9th Sikh Guru Martyrdom for Religious Freedom' },
      { name: 'Shaheedi Diwas Vadde Sahibzade (Chamkaur)', date: '2025-12-22', description: 'Baba Ajit Singh & Baba Jujhar Singh Ji' },
      { name: 'Shaheedi Diwas Chhote Sahibzade (Fatehgarh Sahib)', date: '2025-12-26', description: 'Baba Zorawar Singh & Baba Fateh Singh Ji' },
      { name: 'Shaheedi Diwas Mata Gujri Ji', date: '2025-12-27', description: 'Commemoration at Fatehgarh Sahib' }
    ]
  },
  2026: {
    punjabGovt: [
      { name: 'Republic Day', date: '2026-01-26', description: 'National Republic Day' },
      { name: 'Guru Ravidas Jayanti', date: '2026-02-01', description: 'Birth Anniversary of Guru Ravidas Ji' },
      { name: 'Maha Shivratri', date: '2026-02-16', description: 'Hindu Festival of Lord Shiva' },
      { name: 'Holi', date: '2026-03-04', description: 'Festival of Colors' },
      { name: 'Shahidi Diwas Bhagat Singh, Rajguru, Sukhdev', date: '2026-03-23', description: 'Martyrdom Day of Shaheed Bhagat Singh' },
      { name: 'Eid-ul-Fitr', date: '2026-03-20', description: 'Islamic Festival' },
      { name: 'Good Friday', date: '2026-04-03', description: 'Christian Holiday' },
      { name: 'Dr. B.R. Ambedkar Jayanti', date: '2026-04-14', description: 'Birth Anniversary of Dr. B.R. Ambedkar' },
      { name: 'Maharshi Parshuram Jayanti', date: '2026-04-19', description: 'Birth of Lord Parshuram' },
      { name: 'Eid-ul-Zuha (Bakrid)', date: '2026-05-27', description: 'Islamic Feast of Sacrifice' },
      { name: 'Muharram', date: '2026-06-25', description: 'Islamic Observance' },
      { name: 'Independence Day', date: '2026-08-15', description: 'National Independence Day' },
      { name: 'Janmashtami', date: '2026-09-04', description: 'Birth Anniversary of Lord Krishna' },
      { name: 'Mahatma Gandhi Jayanti', date: '2026-10-02', description: 'Birth Anniversary of Father of Nation' },
      { name: 'Dussehra (Vijaya Dashami)', date: '2026-10-20', description: 'Hindu Festival' },
      { name: 'Maharishi Valmiki Jayanti', date: '2026-10-25', description: 'Birth Anniversary of Maharishi Valmiki' },
      { name: 'Diwali', date: '2026-11-08', description: 'Festival of Lights' },
      { name: 'Vishwakarma Day', date: '2026-11-09', description: 'Day of Lord Vishwakarma' },
      { name: 'Christmas Day', date: '2026-12-25', description: 'Birth of Jesus Christ' }
    ],
    sgpc: [
      { name: 'Parkash Purab Sri Guru Gobind Singh Ji', date: '2026-01-25', description: '10th Sikh Guru Parkash Purab' },
      { name: 'Maghi (Makar Sankranti - Muktsar Sahib)', date: '2026-01-14', description: 'Commemoration of 40 Mukte' },
      { name: 'Hola Mohalla (Sri Anandpur Sahib)', date: '2026-03-05', description: 'Historic Sikh Martial Gathering' },
      { name: 'Khalsa Saajna Diwas (Vaisakhi)', date: '2026-04-14', description: 'Creation of Khalsa Panth in 1699' },
      { name: 'Sirhind Fateh Diwas (Baba Banda Singh Bahadur)', date: '2026-05-14', description: 'Liberation of Sirhind' },
      { name: 'Shaheedi Diwas Sri Guru Arjan Dev Ji', date: '2026-06-19', description: '5th Sikh Guru Martyrdom Day' },
      { name: 'Miri Piri Diwas', date: '2026-07-09', description: 'Temporal and Spiritual Sovereignty of the Sikh Panth' },
      { name: 'Pehla Parkash Sri Guru Granth Sahib Ji', date: '2026-09-12', description: 'Installation of Adi Granth at Sri Harmandir Sahib' },
      { name: 'Bandi Chhor Divas', date: '2026-11-08', description: 'Release of Sri Guru Hargobind Sahib & 52 Kings' },
      { name: 'Parkash Purab Sri Guru Nanak Dev Ji', date: '2026-11-24', description: '1st Sikh Guru Parkash Purab' },
      { name: 'SGPC Foundation Day', date: '2026-11-15', description: 'Founding of SGPC Amritsar in 1920' },
      { name: 'Shaheedi Diwas Sri Guru Tegh Bahadur Ji', date: '2026-12-14', description: '9th Sikh Guru Martyrdom for Religious Freedom' },
      { name: 'Shaheedi Diwas Vadde Sahibzade (Chamkaur)', date: '2026-12-22', description: 'Baba Ajit Singh & Baba Jujhar Singh Ji' },
      { name: 'Shaheedi Diwas Chhote Sahibzade (Fatehgarh Sahib)', date: '2026-12-26', description: 'Baba Zorawar Singh & Baba Fateh Singh Ji' },
      { name: 'Shaheedi Diwas Mata Gujri Ji', date: '2026-12-27', description: 'Commemoration at Fatehgarh Sahib' }
    ]
  },
  2027: {
    punjabGovt: [
      { name: 'Republic Day', date: '2027-01-26', description: 'National Republic Day' },
      { name: 'Guru Ravidas Jayanti', date: '2027-02-21', description: 'Birth Anniversary of Guru Ravidas Ji' },
      { name: 'Maha Shivratri', date: '2027-03-07', description: 'Hindu Festival of Lord Shiva' },
      { name: 'Shahidi Diwas Bhagat Singh, Rajguru, Sukhdev', date: '2027-03-23', description: 'Martyrdom Day of Shaheed Bhagat Singh' },
      { name: 'Good Friday', date: '2027-03-26', description: 'Christian Holiday' },
      { name: 'Eid-ul-Fitr', date: '2027-03-10', description: 'Islamic Festival' },
      { name: 'Dr. B.R. Ambedkar Jayanti', date: '2027-04-14', description: 'Birth Anniversary of Dr. B.R. Ambedkar' },
      { name: 'Independence Day', date: '2027-08-15', description: 'National Independence Day' },
      { name: 'Mahatma Gandhi Jayanti', date: '2027-10-02', description: 'Birth Anniversary of Father of Nation' },
      { name: 'Dussehra', date: '2027-10-10', description: 'Hindu Festival' },
      { name: 'Diwali', date: '2027-10-29', description: 'Festival of Lights' },
      { name: 'Vishwakarma Day', date: '2027-10-30', description: 'Day of Lord Vishwakarma' },
      { name: 'Christmas Day', date: '2027-12-25', description: 'Birth of Jesus Christ' }
    ],
    sgpc: [
      { name: 'Parkash Purab Sri Guru Gobind Singh Ji', date: '2027-01-14', description: '10th Sikh Guru Parkash Purab' },
      { name: 'Maghi (Muktsar Sahib)', date: '2027-01-14', description: 'Commemoration of 40 Mukte' },
      { name: 'Hola Mohalla', date: '2027-03-23', description: 'Historic Sikh Martial Gathering' },
      { name: 'Khalsa Saajna Diwas (Vaisakhi)', date: '2027-04-14', description: 'Creation of Khalsa Panth' },
      { name: 'Shaheedi Diwas Sri Guru Arjan Dev Ji', date: '2027-06-09', description: '5th Sikh Guru Martyrdom Day' },
      { name: 'Pehla Parkash Sri Guru Granth Sahib Ji', date: '2027-09-01', description: 'Installation at Sri Harmandir Sahib' },
      { name: 'Bandi Chhor Divas', date: '2027-10-29', description: 'Release of Sri Guru Hargobind Sahib' },
      { name: 'Parkash Purab Sri Guru Nanak Dev Ji', date: '2027-11-14', description: '1st Sikh Guru Parkash Purab' },
      { name: 'Shaheedi Diwas Sri Guru Tegh Bahadur Ji', date: '2027-12-04', description: '9th Sikh Guru Martyrdom Day' },
      { name: 'Shaheedi Diwas Vadde Sahibzade', date: '2027-12-22', description: 'Chamkaur Sahib Martyrdom' },
      { name: 'Shaheedi Diwas Chhote Sahibzade', date: '2027-12-26', description: 'Fatehgarh Sahib Shaheedi Sabha' }
    ]
  },
  2028: {
    punjabGovt: [
      { name: 'Republic Day', date: '2028-01-26', description: 'National Republic Day' },
      { name: 'Shahidi Diwas Bhagat Singh, Rajguru, Sukhdev', date: '2028-03-23', description: 'Martyrdom Day of Shaheed Bhagat Singh' },
      { name: 'Dr. B.R. Ambedkar Jayanti', date: '2028-04-14', description: 'Birth Anniversary of Dr. B.R. Ambedkar' },
      { name: 'Independence Day', date: '2028-08-15', description: 'National Independence Day' },
      { name: 'Mahatma Gandhi Jayanti', date: '2028-10-02', description: 'Birth Anniversary of Father of Nation' },
      { name: 'Diwali', date: '2028-10-17', description: 'Festival of Lights' },
      { name: 'Christmas Day', date: '2028-12-25', description: 'Birth of Jesus Christ' }
    ],
    sgpc: [
      { name: 'Maghi', date: '2028-01-14', description: 'Muktsar Sahib' },
      { name: 'Khalsa Saajna Diwas (Vaisakhi)', date: '2028-04-14', description: 'Creation of Khalsa' },
      { name: 'Shaheedi Diwas Vadde Sahibzade', date: '2028-12-22', description: 'Chamkaur Sahib Martyrdom' },
      { name: 'Shaheedi Diwas Chhote Sahibzade', date: '2028-12-26', description: 'Fatehgarh Sahib' }
    ]
  }
};

/**
 * Returns the curated Punjab Government official gazetted holidays for a specific year.
 */
export function getPunjabGovtHolidays(year: number): HolidayItem[] {
  const data = HOLIDAY_DATABASE[year]?.punjabGovt;
  if (data && data.length > 0) {
    return data.map((item, idx) => ({
      id: `pb-govt-${year}-${idx + 1}`,
      date: item.date,
      name: item.name,
      category: 'punjab_govt',
      description: item.description || 'Punjab Government Gazetted Holiday'
    }));
  }

  // Fallback generation for non-indexed years
  const fallbackHolidays = [
    { name: 'Republic Day', date: `${year}-01-26`, desc: 'National Republic Day' },
    { name: 'Shahidi Diwas Bhagat Singh, Rajguru, Sukhdev', date: `${year}-03-23`, desc: 'Martyrdom Day' },
    { name: 'Dr. B.R. Ambedkar Jayanti', date: `${year}-04-14`, desc: 'Birth Anniversary' },
    { name: 'Vaisakhi', date: `${year}-04-14`, desc: 'Harvest Festival / Khalsa Day' },
    { name: 'Independence Day', date: `${year}-08-15`, desc: 'National Independence Day' },
    { name: 'Mahatma Gandhi Jayanti', date: `${year}-10-02`, desc: 'Birth Anniversary' },
    { name: 'Christmas Day', date: `${year}-12-25`, desc: 'Christmas' },
  ];

  return fallbackHolidays.map((f, i) => ({
    id: `pb-govt-${year}-${i + 1}`,
    date: f.date,
    name: f.name,
    category: 'punjab_govt',
    description: f.desc
  }));
}

/**
 * Returns the official SGPC recognized Sikh Gurpurabs and historical commemoration holidays.
 */
export function getSgpcHolidays(year: number): HolidayItem[] {
  const data = HOLIDAY_DATABASE[year]?.sgpc;
  if (data && data.length > 0) {
    return data.map((item, idx) => ({
      id: `sgpc-${year}-${idx + 1}`,
      date: item.date,
      name: item.name,
      category: 'sgpc',
      description: item.description || 'SGPC Gurpurab / Religious Observance'
    }));
  }

  // Fallback generation for non-indexed years
  const fallbackSgpc = [
    { name: 'Maghi (Sri Muktsar Sahib)', date: `${year}-01-14`, desc: '40 Mukte Commemoration' },
    { name: 'Khalsa Saajna Diwas (Vaisakhi)', date: `${year}-04-14`, desc: 'Establishment of Khalsa Panth' },
    { name: 'Sirhind Fateh Diwas', date: `${year}-05-14`, desc: 'Victory of Baba Banda Singh Bahadur' },
    { name: 'Miri Piri Diwas', date: `${year}-07-09`, desc: 'Sri Guru Hargobind Sahib Ji' },
    { name: 'Pehla Parkash Sri Guru Granth Sahib Ji', date: `${year}-09-01`, desc: 'Sri Harmandir Sahib' },
    { name: 'SGPC Foundation Day', date: `${year}-11-15`, desc: 'Founding of SGPC in 1920' },
    { name: 'Shaheedi Diwas Vadde Sahibzade', date: `${year}-12-22`, desc: 'Chamkaur Sahib' },
    { name: 'Shaheedi Diwas Chhote Sahibzade', date: `${year}-12-26`, desc: 'Fatehgarh Sahib Shaheedi Sabha' },
    { name: 'Shaheedi Diwas Mata Gujri Ji', date: `${year}-12-27`, desc: 'Fatehgarh Sahib' },
  ];

  return fallbackSgpc.map((f, i) => ({
    id: `sgpc-${year}-${i + 1}`,
    date: f.date,
    name: f.name,
    category: 'sgpc',
    description: f.desc
  }));
}

/**
 * Returns merged list of Punjab Govt and SGPC holidays for a given year without duplicate dates.
 */
export function getAllPunjabAndSgpcHolidays(year: number): HolidayItem[] {
  const pb = getPunjabGovtHolidays(year);
  const sgpc = getSgpcHolidays(year);

  const merged: HolidayItem[] = [...pb];
  for (const s of sgpc) {
    const existing = merged.find(m => m.date === s.date);
    if (!existing) {
      merged.push(s);
    } else {
      // Merge names if both fall on same date
      existing.name = `${existing.name} / ${s.name}`;
      existing.category = 'sgpc';
    }
  }

  // Sort by date ascending
  return merged.sort((a, b) => a.date.localeCompare(b.date));
}
