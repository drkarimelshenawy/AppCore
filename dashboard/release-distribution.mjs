// Distribution audience, not APK signing/build quality.
export function distributionChoices({production=false,hatchtracker=false,english=false}={}){
 const final=['production',english?'Final release — users':'نسخة نهائية — للمستخدمين'];
 const pilot=['pilot',english?'QA release — testing':'نسخة تجريبية — للاختبار'];
 return hatchtracker?[final]:production?[final,pilot]:[pilot];
}
