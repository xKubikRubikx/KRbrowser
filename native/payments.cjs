// Block card verification code persistence even if a caller supplies a code
// despite the disabled preference. Keep schema and explicit deletion support.
const fs=require('node:fs'),path=require('node:path')
const db='components/autofill/core/browser/webdata/payments/payments_autofill_table.cc'
const view='chrome/browser/ui/webui/settings/settings_localized_strings_provider.cc'
function edit(file,steps){
 const target=path.join(__dirname,'src',file)
 let s=fs.readFileSync(target,'utf8')
 for(const [start,end,body] of steps){
  const a=s.indexOf(start)
  const b=end?s.indexOf(end,a+start.length):a+start.length
  if(a<0||b<=a||s.lastIndexOf(start)!==a)throw Error('Review CVC source: '+start)
  s=s.slice(0,a)+body+s.slice(b)
 }
 fs.writeFileSync(target,s)
}
edit(view,[['html_source->AddBoolean("cvcStorageAvailable", true);',null,'html_source->AddBoolean("cvcStorageAvailable", false);']])
edit(db,[
 ['void BindLocalStoredCvcToStatement(', 'void BindMaskedBankAccountToStatement(', ''],
 ['  // We have 2 independent DB operations:\n  // 1. Insert a credit_card', '  sql::Statement card_statement;', '  // KRbrowser stores the card only. Never persist its verification code.\n'],
 ['  // If credit card contains cvc, will store cvc in local_stored_cvc table.', '  return true;\n}', ''],
 ['  bool cvc_result = UpdateLocalCvc(credit_card.guid(), credit_card.cvc());', '  old_credit_card->set_cvc', '  // Ignore security code differences when comparing the other fields.\n'],
 ['  return cvc_result || card_result;',null,'  return card_result;'],
 ['  sql::Statement cvc_statement;\n  // The INSERT OR REPLACE inserts the new or updates an existing card.', '\n}', '  return false;  // KRbrowser never stores a local CVC.'],
 ['bool PaymentsAutofillTable::AddServerCvc(const ServerCvc& server_cvc) {','bool PaymentsAutofillTable::RemoveServerCvc(',`bool PaymentsAutofillTable::AddServerCvc(const ServerCvc&) {
  return false;
}

bool PaymentsAutofillTable::UpdateServerCvc(const ServerCvc&) {
  return false;
}

`]
])
