/** Synthetic read-only UI cases. Import only into the isolated local UI harness. */
export function makeScoreRows(base) {
  return [
    { ...base, cisaKev:false, id: 'CVE-2099-90001', title:'QA A: Critical CVSS, lower review priority', priorityScore:2.9, cvssScore:9.8, cvssVersion:'3.1', cvssVector:'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', severity:'CRITICAL', epssScore:0.01626 },
    { ...base, cisaKev:false, id: 'CVE-2099-90002', title:'QA B: Higher CVSS, lower priority', priorityScore:2.8, cvssScore:10, cvssVersion:'3.1', severity:'CRITICAL', epssScore:0.1 },
    { ...base, cisaKev:false, id: 'CVE-2099-90003', title:'QA C: Missing CVSS and EPSS', priorityScore:0, cvssScore:null, cvssVersion:null, severity:'UNKNOWN', epssScore:null },
    { ...base, cisaKev:false, id: 'CVE-2099-90004', title:'QA D: Actual zero scores', priorityScore:0, cvssScore:0, cvssVersion:'3.1', severity:'UNKNOWN', epssScore:0 },
    { ...base, cisaKev:false, id: 'CVE-2099-90005', title:'QA E: Same priority, different severity', priorityScore:2.9, cvssScore:5.5, cvssVersion:'3.1', severity:'MEDIUM', epssScore:0.02 },
    { ...base, cisaKev:false, id: 'CVE-2099-90006', title:'QA F: Score-category conflict', priorityScore:1, cvssScore:9.8, cvssVersion:'3.1', severity:'LOW', epssScore:0 },
    { ...base, cisaKev:false, id: 'CVE-2099-90007', title:'QA G: CVSS version absent', priorityScore:1, cvssScore:9.8, cvssVersion:null, severity:'CRITICAL', epssScore:null },
    { ...base, cisaKev:false, id: 'CVE-2099-90008', title:'QA H: CVSS 2.0 scales differ', priorityScore:1, cvssScore:9.8, cvssVersion:'2.0', severity:'HIGH', epssScore:0.1 },
    { ...base, id:'CVE-2099-90009', title:'QA I: known exploitation without CVSS', priorityScore:5.5, cvssScore:null,cvssVersion:null, severity:'UNKNOWN', epssScore:null,cisaKev:true,knownExploited:true },
  ];
}
