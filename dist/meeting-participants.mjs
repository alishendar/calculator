import {esc} from './facade-report.mjs';

export function participantRows(participants){
 return participants.map((person,index)=>'<div class="admin-participant" data-person-index="'+index+'">'+
    '<label class="field">Participant '+(index+1)+'<input name="participant-'+index+'" value="' +esc(person.name)+'"></label>'+
    '<label class="field">Entreprise<input name="company-'+index+'" value="'+esc(person.company)+'"></label>'+
    '<label class="field">Métier / fonction<input name="trade-'+index+'" value="'+esc(person.trade)+'"></label>'+
    '<label class="row admin-presence"><input type="checkbox" name="present-'+index+'"'+
    (person.present?' checked':'')+'> Présent</label></div>').join('');
}
