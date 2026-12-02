// Labels only; keep existing policy keys and safe testing default.
export function distributionChoices({production=false,hatchtracker=false,english=false}={}){
 const final=['production',english?'Final release':'نسخة نهائية'];
 const pilot=['pilot',english?'QA release':'نسخة تجريبية'];
 return hatchtracker?[final]:production?[pilot,final]:[pilot];
}
