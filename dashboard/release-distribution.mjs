// Distribution audience, not APK signing or build quality.
export function distributionChoices({production=false,hatchtracker=false,english=false}={}){
 const final=['production',english?'Final release — users':'نسخة نهائية — للمستخدمين'];
 const pilot=['pilot',english?'QA release — testing':'نسخة تجريبية — للاختبار'];
 return production&&!hatchtracker?[final,pilot]:[pilot];
}
