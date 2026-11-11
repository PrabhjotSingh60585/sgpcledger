// Official SGPC Directorate of Education - Institutional Schools Directory
// Master listing of 53 SGPC affiliated and constituent Senior Secondary, High, and Public Schools.
// Note: Each school has its unique portal setup from its branch. If a branch does not have an active registered ID, fee portal features are unavailable.

export interface SgpcSchoolDirectoryItem {
  id: string;
  name: string;
  branchId?: string; // Present only if branch has unique active portal setup
  address: string;
  district: string;
  state: string;
  principal: string;
  email: string;
  mobile: string;
  affiliation?: string;
  badge?: string;
  hasActiveFeePortal: boolean; // true ONLY if branch has unique registered portal ID
  portalUrl?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export function isSchoolPortalActive(school: SgpcSchoolDirectoryItem | null | undefined): boolean {
  // A registered branch ID is sufficient. Rows saved before the flag existed
  // omit hasActiveFeePortal, which used to hide the live fee portal.
  return Boolean(school && school.branchId && school.branchId.trim().length > 0 && school.hasActiveFeePortal !== false);
}

export const SGPC_SCHOOLS_DIRECTORY: SgpcSchoolDirectoryItem[] = [
  {
    id: 'sgpc-sch-01',
    name: 'Bhupindra Khalsa Senior Secondary School',
    address: 'Basant Singh Road, Moga',
    district: 'Moga',
    state: 'Punjab',
    principal: 'S. Kulwant Singh (Officiating)',
    email: 'BHUPINDRAKHALSA@YAHOO.IN',
    mobile: '62808-12631',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-02',
    name: 'Khalsa Senior Secondary School',
    address: 'Bir Baba Budha Sahib Thatha, Tarn Taran',
    district: 'Tarn Taran',
    state: 'Punjab',
    principal: 'Jagroop Kaur (Officiating)',
    email: 'kbs53@ymail.com',
    mobile: '95012-18833',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-03',
    name: 'Khalsa Collegiate Senior Sec. School, Garhdiwala',
    address: 'Garhdiwala, Distt. Hoshiarpur-144207',
    district: 'Hoshiarpur',
    state: 'Punjab',
    principal: 'Dr. Jaspal Singh',
    email: 'kcghoshiarpur@gmail.com',
    mobile: '98554-53872',
    badge: 'Collegiate Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-04',
    name: 'Guru Teg Bahadur Khalsa Senior Secondary School',
    address: 'Dhainpur Road, Baba Bakala Sahib, Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'S. Dilbag Singh (Officiating)',
    email: 'gtbkhalsa.sssbbk@gmail.com',
    mobile: '81467-76300',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-05',
    name: 'Guru Nanak Khalsa Senior Secondary School',
    address: 'VPO Takhtupura, Teh. Nihal Singh Wala, Distt. Moga',
    district: 'Moga',
    state: 'Punjab',
    principal: 'S. Sandeep Singh',
    email: 'gnks.takhtupura@gmail.com',
    mobile: '87604-00072',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-06',
    name: 'Sri Guru Tegh Bahadur Khalsa Collegiate School For Girls',
    address: 'Aakar, Distt. Patiala',
    district: 'Patiala',
    state: 'Punjab',
    principal: 'Dr. Gurtej Singh',
    email: 'gtbaakar@gmail.com',
    mobile: '94638-61316',
    badge: 'Girls Collegiate',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-07',
    name: 'Sri Mata Ganga Girls Senior Secondary School',
    address: 'VPO Baba Bakala, Sri Amritsar-143202',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'S. Harmandeep Singh (Officiating)',
    email: 'smggschool@gmail.com',
    mobile: '81460-88188',
    badge: 'Girls Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-08',
    name: 'Sri Guru Hargobind Sahib Khalsa Public School',
    address: 'Manji Sahib Kottan, Distt. Ludhiana - 141412',
    district: 'Ludhiana',
    state: 'Punjab',
    principal: 'Kuldip Kaur',
    email: '0063124@gmail.com',
    mobile: '',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-09',
    name: 'Guru Hargobind Sahib Khalsa Girls Collegiate School',
    address: 'Karhali Sahib, Patiala',
    district: 'Patiala',
    state: 'Punjab',
    principal: 'Dr. Ramanjit Kaur',
    email: 'ghskgc@yahoo.com',
    mobile: '98559-68641',
    badge: 'Girls Collegiate',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-10',
    name: 'Maharaja Ranjit Singh Public School, Rattoke',
    address: 'Vill. Rattoke, Near Khemkaran, Teh. Patti, Tarn Taran',
    district: 'Tarn Taran',
    state: 'Punjab',
    principal: 'Dharamvir Kaur (Teacher Incharge)',
    email: 'mrshighschool5@gmail.com',
    mobile: '99149-58807',
    badge: 'Public High School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-11',
    name: 'Baba Ajapal Singh Khalsa Public School (ICSE)',
    branchId: 'baba_ajapal_singh',
    address: 'Gohrian Wala Gurdwara, Nabha, Patiala',
    district: 'Patiala',
    state: 'Punjab',
    principal: 'Tejinder Kaur',
    email: 'BASKHALSA15@GMAIL.COM',
    mobile: '75088-00110',
    affiliation: 'ICSE Affiliated',
    badge: 'ICSE Affiliated • Live Portal',
    hasActiveFeePortal: true
  },
  {
    id: 'sgpc-sch-12',
    name: 'Baba Gurditta Ji Public School',
    address: 'V.P.O. Jindwari, Teh. Nangal, Distt. Roopnagar',
    district: 'Roopnagar',
    state: 'Punjab',
    principal: 'Harpreet Kaur',
    email: 'bjindwari@yahoo.in',
    mobile: '81950-77600',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-13',
    name: 'Sri Guru Hargobind Sahib Public Senior Secondary School',
    address: 'VPO Ramdas, Teh. Ajnala, Distt. Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Amandeep Kaur',
    email: 'ramdasschool1212@gmail.com',
    mobile: '99146-11099',
    badge: 'Public Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-14',
    name: 'Sri Guru Tegh Bahadur Khalsa School, GSR',
    address: 'Gurusar Sudhar, Distt. Ludhiana',
    district: 'Ludhiana',
    state: 'Punjab',
    principal: 'Principal Incharge',
    email: 'SGTBKHALSASCHOOLGSR@YAHOO.COM',
    mobile: '',
    badge: 'Khalsa School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-15',
    name: 'Guru Gobind Singh Khalsa Collegiate School For Women',
    address: 'Vill. Jhar Sahib, PO Behlolpur, Teh. Samrala, Distt. Ludhiana -141121',
    district: 'Ludhiana',
    state: 'Punjab',
    principal: 'Dr. Rajinder Kaur',
    email: 'ggskhalsa.jharsahib@gmail.com',
    mobile: '62846-61434',
    badge: 'Women Collegiate',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-16',
    name: 'Khalsa Public Senior Secondary School, Jand Sahib',
    address: 'Jand Sahib, Teh Chamkaur Sahib, Distt. Roopnagar',
    district: 'Roopnagar',
    state: 'Punjab',
    principal: 'Dimple Dhillon',
    email: 'Kpsssjs@gmail.com',
    mobile: '98767-92485',
    badge: 'Public Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-17',
    name: 'Bibi Rajni Senior Secondary School',
    address: 'Near Railway Station, Patti, Tarn Taran',
    district: 'Tarn Taran',
    state: 'Punjab',
    principal: 'S. Prabhjit Singh (Officiating)',
    email: 'sbibirajni@yahoo.in',
    mobile: '88376-81363',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-18',
    name: 'Sri Guru Ramdas Khalsa Senior Secondary School',
    address: 'Ramsar Road, Chattwind Gate, Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Mamta Kaur',
    email: 'sgrd.38@gmail.com',
    mobile: '98881-94372',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-19',
    name: 'Baba Budha Ji Public Senior Secondary School',
    address: 'Bir Sahib, Thatha, Tarn Taran',
    district: 'Tarn Taran',
    state: 'Punjab',
    principal: 'Sarabjeet Kaur',
    email: 'bbbsss.tt@gmail.com',
    mobile: '98550-76662',
    badge: 'Public Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-20',
    name: 'Guru Nanak Dev Academy, Othian',
    address: 'Village Othian, P.O Qila Lal Singh, Teh. Batala, Distt. Gurdaspur-143505',
    district: 'Gurdaspur',
    state: 'Punjab',
    principal: 'S. Gursharan Singh (Incharge)',
    email: 'gndaothian@gmail.com',
    mobile: '98147-97400',
    badge: 'Public Academy',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-21',
    name: 'Sri Guru Ramdas Public High School',
    address: 'Golden Temple Colony, Sultanwind Road, Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Pooja Sharma',
    email: 'sgrdphschool@gmail.com',
    mobile: '98786-47369',
    badge: 'Public High School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-22',
    name: 'Sri Guru Gobind Singh Senior Secondary School',
    address: 'Near Grain Market, Khanna, Ludhiana',
    district: 'Ludhiana',
    state: 'Punjab',
    principal: 'Bhinderpal Kaur (Officiating)',
    email: 'sggskhanna@gmail.com',
    mobile: '84275-00722',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-23',
    name: 'Kallar Khalsa Senior Secondary School',
    address: 'Hariana, Distt. Hoshiarpur',
    district: 'Hoshiarpur',
    state: 'Punjab',
    principal: 'Smt. Rita Saini',
    email: 'kallarkhalsa@yahoo.in',
    mobile: '98148-25931',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-24',
    name: 'Parivar Vichhora Public High School',
    address: 'Sirsa Nangal, Distt. Roopnagar',
    district: 'Roopnagar',
    state: 'Punjab',
    principal: 'Sarabjeet Singh (Officiating)',
    email: 'pvphighschool4@gmail.com',
    mobile: '81949-61222',
    badge: 'Public High School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-25',
    name: 'Khalsa Senior Secondary School, Guru Ka Bagh',
    address: 'Village Guru Ka Bagh, Teh. Ajnala, Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Prabhdeep Kaur (Officiating)',
    email: 'Khalsaschool.gurukabagh@yahoo.in',
    mobile: '98885-40580',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-26',
    name: 'Guru Arjun Dev Public High School',
    address: 'Vill. Barth Sahib, Post Office Sarna, Pathankot',
    district: 'Pathankot',
    state: 'Punjab',
    principal: 'Harjit Kaur',
    email: 'guruarjundevpublicschool405@gmail.com',
    mobile: '95929-01919',
    badge: 'Public High School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-27',
    name: 'Sri Guru Nanak Girls Senior Secondary School',
    address: 'Ghee Mandi, Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Kirandeep',
    email: 'sgngssschool@gmail.com',
    mobile: '',
    badge: 'Girls Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-28',
    name: 'Sri Guru Hargobind Sahib Khalsa Senior Secondary School',
    address: 'Chheharta Sahib, Sri Amritsar',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Raj Anmol Kaur',
    email: 'Kaurrajanmol919@gmail.com',
    mobile: '95929-99949',
    badge: 'Senior Secondary',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-29',
    name: 'Dasmesh Public Senior Secondary School, Raikot',
    address: 'Tahliana Sahib Raikot, Ludhiana',
    district: 'Ludhiana',
    state: 'Punjab',
    principal: 'Balkar Singh',
    email: 'dpsts.raikot@gmail.com',
    mobile: '75270-07352',
    badge: 'Public Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-30',
    name: 'Mata Damodari Khalsa Kanya Senior Secondary School',
    address: 'Usha Patti, V.P.O Daroli Bhai, Moga',
    district: 'Moga',
    state: 'Punjab',
    principal: 'Ramandeep Kaur',
    email: 'mdkkm2000@yahoo.in',
    mobile: '80540-10043',
    badge: 'Kanya Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-31',
    name: 'Sahibzada Jujhar Singh Public School',
    address: 'VPO Kot Dharmu, Tehsil/District Mansa',
    district: 'Mansa',
    state: 'Punjab',
    principal: 'Satvinder Kaur',
    email: 'sjsps.kotdharmu@gmail.com',
    mobile: '97797-88493',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-32',
    name: 'Guru Teg Bahadur Khalsa Public School, Kaithal',
    address: 'Khurana Road, Kaithal, Haryana-136027',
    district: 'Kaithal',
    state: 'Haryana',
    principal: 'Amarjeet Kaur',
    email: 'khalsaschool201@gmail.com',
    mobile: '98968-92176',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-33',
    name: 'Dashmesh Public School, Gurplah Sahib',
    address: 'Gurplah Sahib, Teh. Haroli, Distt. Una (H.P.)',
    district: 'Una',
    state: 'Himachal Pradesh',
    principal: 'Dalwinder Kaur',
    email: 'dpsgurplah@gmail.com',
    mobile: '98554-02110',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-34',
    name: 'Sant Baba Fateh Singh Public Secondary School',
    address: 'Balloh Badiala, Bathinda',
    district: 'Bathinda',
    state: 'Punjab',
    principal: 'Ranjit Singh',
    email: 'school.ballohbadiala@gmail.com',
    mobile: '79739-10685',
    badge: 'Secondary School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-35',
    name: 'Sant Harchand Singh Longowal Public School',
    address: 'Sherpur, Sangrur',
    district: 'Sangrur',
    state: 'Punjab',
    principal: 'Gurpreet Kaur',
    email: 'shslps.sherpur@gmail.com',
    mobile: '99887-41397',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-36',
    name: 'Maharaja Ranjit Singh Public School, Dayalpura',
    address: 'Dayalpura, Circular Road, Tarn Taran',
    district: 'Tarn Taran',
    state: 'Punjab',
    principal: 'Gureet Kaur',
    email: 'maharajatarntaran87@gmail.com',
    mobile: '70875-02784',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-37',
    name: 'Baba Ajay Singh Khalsa Public School',
    address: 'Gurdas Nangal, Gurdaspur',
    district: 'Gurdaspur',
    state: 'Punjab',
    principal: 'Dr. Gurjit Singh (Principal Incharge)',
    email: 'prin.baskc@gmail.com',
    mobile: '93315-30002',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-38',
    name: 'Guru Teg Bahadur Public School, Chhajli',
    address: 'Chhajli, Sangrur',
    district: 'Sangrur',
    state: 'Punjab',
    principal: 'S. Gurpreet Singh',
    email: 'gtbps.chhajli@gmail.com',
    mobile: '99151-02338',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-39',
    name: 'Dashmesh Public Senior Secondary School, Manuke',
    address: 'Manuke, Teh. Jagraon, Distt. Ludhiana',
    district: 'Ludhiana',
    state: 'Punjab',
    principal: 'Jaswinder Singh',
    email: 'dpsss.manuke@gmail.com',
    mobile: '98883-22088',
    badge: 'Public Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-40',
    name: 'Bhai Nand Lal Public School',
    address: 'Sri Anandpur Sahib, Distt. Roopnagar 140118',
    district: 'Roopnagar',
    state: 'Punjab',
    principal: 'S. Satnam Singh',
    email: 'bhainandlalpublicschool@gmail.com',
    mobile: '98772-35270',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-41',
    name: 'Sahibzada Ajit Singh Public School, Ladhewal',
    address: 'Ladhewal, Mahilpur, Distt. Hoshiarpur-146105',
    district: 'Hoshiarpur',
    state: 'Punjab',
    principal: 'Rajwinder Kaur',
    email: 'sahibzadaajitsinghji@yahoo.in',
    mobile: '81464-41918',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-42',
    name: 'Guru Gobind Singh Public School, Maluka',
    address: 'Near Gurdwara, Village Maluka, Bathinda',
    district: 'Bathinda',
    state: 'Punjab',
    principal: 'Gurinder Kaur',
    email: 'ggsps.maluka@gmail.com',
    mobile: '98887-18300',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-43',
    name: 'Mata Gujri Public School, Thehri Sahib',
    address: 'Thehri Sahib, Sri Muktsar Sahib',
    district: 'Muktsar',
    state: 'Punjab',
    principal: 'S. Kuldeep Singh (Officiating)',
    email: 'mgps_thehrisahib@yahoo.co.in',
    mobile: '99148-73337',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-44',
    name: 'Bhai Maha Singh Khalsa Public School',
    address: 'Vill. Baluana, Mukatsar Road, Jalalabad, Fazilka',
    district: 'Fazilka',
    state: 'Punjab',
    principal: 'S. Gurmeet Singh (Teacher In-charge)',
    email: 'Principaljalalabad@gmail.com',
    mobile: '94646-85608',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-45',
    name: 'Mata Sundri Public School, Kot Shamir',
    address: 'Kot Shamir, Bathinda',
    district: 'Bathinda',
    state: 'Punjab',
    principal: 'Dr. Manorma Samag',
    email: 'msps_kotshamir@yahoo.com',
    mobile: '98881-83571',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-46',
    name: 'Sri Guru Hargobind Sahib Khalsa Public School, Hargobindpur',
    address: 'Near Bus Stop, Sri Hargobindpur, Gurdaspur',
    district: 'Gurdaspur',
    state: 'Punjab',
    principal: 'S. Harpreet Singh',
    email: 'principal.harpreet.sghs@gmail.com',
    mobile: '98142-12073',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-47',
    name: 'Sahibzada Ajit Singh Public School, Bazeedpur',
    address: 'Bazeedpur, Ferozepur',
    district: 'Ferozepur',
    state: 'Punjab',
    principal: 'Karuna Jain',
    email: 'bazeedpur@yahoo.com',
    mobile: '88721-54546',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-48',
    name: 'Bhai Behlo Public School, Phaphre Bhaike',
    address: 'VPO Phaphre Bhaike, District Mansa',
    district: 'Mansa',
    state: 'Punjab',
    principal: 'Rajinder Singh',
    email: 'bbps.phaphrebhaike@gmail.com',
    mobile: '79861-42605',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-49',
    name: 'Sahibzada Zorawar Singh Public School, Nadala',
    address: 'V.P.O. Nadala, Distt. Kapurthala',
    district: 'Kapurthala',
    state: 'Punjab',
    principal: 'Parminder Kaur',
    email: 'szspsnadala@gmail.com',
    mobile: '83601-48442',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-50',
    name: 'Guru Gobind Singh Public Senior Secondary School, Jaitu',
    address: 'Jaitu Kotkapura Road, Gangsar Jaitu, Faridkot',
    district: 'Faridkot',
    state: 'Punjab',
    principal: 'Rajwinder Kaur Dhillon',
    email: 'ggsps25563@gmail.com',
    mobile: '98782-97225',
    badge: 'Public Sr. Sec.',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-51',
    name: 'Sahibzada Baba Fateh Singh Public School',
    address: 'Guru Ka Bagh, Tehsil Ajnala, Sri Amritsar Sahib',
    district: 'Amritsar',
    state: 'Punjab',
    principal: 'Prabhdeep Kaur',
    email: 'sahibzada.school1@gmail.com',
    mobile: '98885-40580',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-52',
    name: 'Sant Mohan Singh Matwala Public School',
    address: 'Village: Tilokewala, Distt. Sirsa, Haryana',
    district: 'Sirsa',
    state: 'Haryana',
    principal: 'S. Ranjit Singh',
    email: 'prismsmpa@gmail.com',
    mobile: '79739-10685',
    badge: 'Public School',
    hasActiveFeePortal: false
  },
  {
    id: 'sgpc-sch-53',
    name: 'Guru Teg Bahadur Public School, Chhajli Sunam',
    address: 'Chhajli, Teh. Sunam, Sangrur',
    district: 'Sangrur',
    state: 'Punjab',
    principal: 'Parneet Kaur',
    email: 'dsskapalmochan@gmail.com',
    mobile: '99144-52483',
    badge: 'Public School',
    hasActiveFeePortal: false
  }
];

export const SGPC_DISTRICTS = Array.from(
  new Set(SGPC_SCHOOLS_DIRECTORY.map(s => s.district))
).sort();

/**
 * Resolves whether a school has an active registered branch and portal
 */
export function findSchoolByBranchId(
  schools: SgpcSchoolDirectoryItem[],
  branchId: string | null | undefined
): SgpcSchoolDirectoryItem | null {
  if (!branchId || !schools || schools.length === 0) return null;
  const cleanId = branchId.trim().toLowerCase();
  return (
    schools.find((s) => s.branchId && s.branchId.trim().toLowerCase() === cleanId) ||
    null
  );
}

/**
 * Fetch dynamic directory from the server/Firestore with fallback to standard 53 institutions.
 */
export async function fetchLiveSchoolsDirectory(): Promise<SgpcSchoolDirectoryItem[]> {
  try {
    const res = await fetch('/api/schools-directory', { cache: 'no-store' });
    if (!res.ok) return SGPC_SCHOOLS_DIRECTORY;
    const data = await res.json();
    if (data.success && Array.isArray(data.schools) && data.schools.length > 0) {
      return data.schools;
    }
    return SGPC_SCHOOLS_DIRECTORY;
  } catch (error) {
    console.warn('[schools-directory] Falling back to static directory:', error);
    return SGPC_SCHOOLS_DIRECTORY;
  }
}

