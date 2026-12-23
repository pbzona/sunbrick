import { DEFAULT_SHIFT_HOURS, HOUR, type RoutinePhase, type World } from './types';

export const day=(w:World)=>Math.floor(w.time/(24*HOUR))+1;
export const hour=(w:World)=>w.time/HOUR%24;
export const shiftHoursSinceDawn=(w:World)=>(hour(w)-7+24)%24;
export const routinePhase=(w:World):RoutinePhase=>{
 const h=shiftHoursSinceDawn(w),shift=Math.max(4,Math.min(22,w.shiftHours));
 if(h<shift)return 'work';
 return h<Math.min(22.5,shift+2)?'evening':'sleep';
};
export const isWorkHour=(w:World)=>routinePhase(w)==='work';
export const isOvertime=(w:World)=>isWorkHour(w)&&shiftHoursSinceDawn(w)>=DEFAULT_SHIFT_HOURS;
export const phaseAt=(h:number)=>h>=7&&h<10?0:h>=10&&h<14?1:h>=14&&h<19?2:3;
export const phase=(w:World)=>phaseAt(hour(w));

export type WeatherKind='temperate'|'cold'|'drought'|'heatwave'|'sandstorm';
export type WeatherSeverity=1|2|3;
export type WeatherEvent={cycle:number,kind:Exclude<WeatherKind,'temperate'>,startDay:number,duration:number,severity:WeatherSeverity};
export const TEMPERATE_RECOVERY_DAYS=3;
const weatherSeverityForCycle=(cycle:number):WeatherSeverity=>cycle<=2?1:cycle<=4?2:3;
const weatherDurationForCycle=(cycle:number)=>cycle<=2?2:cycle<=4?3:4;
const OPENING_CYCLES:WeatherEvent['kind'][]=['cold','drought','heatwave','drought','cold','sandstorm'];
const LATER_CYCLES:WeatherEvent['kind'][]=['heatwave','drought','cold','sandstorm'];

export function weatherEventForCycle(cycle:number):WeatherEvent{
 let startDay=4;
 for(let c=1;c<cycle;c++)startDay+=weatherDurationForCycle(c)+TEMPERATE_RECOVERY_DAYS;
 const kind=cycle<=OPENING_CYCLES.length?OPENING_CYCLES[cycle-1]:LATER_CYCLES[(cycle-OPENING_CYCLES.length-1)%LATER_CYCLES.length];
 return {cycle,kind,startDay,duration:weatherDurationForCycle(cycle),severity:weatherSeverityForCycle(cycle)};
}

export function weatherSchedule(count=6,fromCycle=1):WeatherEvent[]{
 return Array.from({length:count},(_,i)=>weatherEventForCycle(fromCycle+i));
}

export function activeWeather(w:World):WeatherEvent|null{
 const d=day(w);
 for(let c=1;c<200;c++){
  const ev=weatherEventForCycle(c);
  if(d<ev.startDay)return null;
  if(d<ev.startDay+ev.duration)return ev;
 }
 return null;
}

export function upcomingWeather(w:World,count=3):WeatherEvent[]{
 const d=day(w),out:WeatherEvent[]=[];
 for(let c=1;out.length<count&&c<200;c++){
  const ev=weatherEventForCycle(c);
  if(ev.startDay>d)out.push(ev);
 }
 return out;
}

export function weatherForecast(w:World,count=3){
 const current=activeWeather(w),upcoming=upcomingWeather(w,count),next=upcoming[0];
 return {current,next,upcoming,daysUntilNext:Math.max(0,next.startDay-day(w)),isTemperate:!current};
}

export const weatherKindLabel=(k:WeatherKind)=>k==='cold'?'Cold snap':k==='drought'?'Drought':k==='heatwave'?'Heatwave':k==='sandstorm'?'Sandstorm':'Temperate';
export const weatherSeverityLabel=(s:WeatherSeverity)=>s===1?'Mild':s===2?'Moderate':'Severe';
export type TempBand='cold'|'cool'|'mild'|'warm'|'hot';
export type TempUnit='C'|'F';
export const toDisplayTemp=(celsius:number,unit:TempUnit='C')=>unit==='F'?Math.round(celsius*9/5+32):Math.round(celsius);
export const formatTemp=(celsius:number,unit:TempUnit='C')=>`${toDisplayTemp(celsius,unit)}°${unit}`;
export const formatTempRange=(range:{low:number,high:number},unit:TempUnit='C')=>`${toDisplayTemp(range.low,unit)}°–${toDisplayTemp(range.high,unit)}°${unit}`;
const weatherTempOffset=(kind:WeatherKind,severity:WeatherSeverity=1)=>kind==='cold'?-(5+severity*4):kind==='drought'?(1+severity*3):kind==='heatwave'?(6+severity*4):kind==='sandstorm'?2:0;

export function ambientTemp(w:World){
 const h=hour(w),ev=activeWeather(w);
 const base=22-7*Math.cos(((h-4)/24)*Math.PI*2);
 return Math.round(base+(ev?weatherTempOffset(ev.kind,ev.severity):0));
}

export function weatherTempRange(kind:WeatherKind,severity:WeatherSeverity=1){
 const offset=weatherTempOffset(kind,severity);
 return {low:15+offset,high:29+offset};
}

export const tempBand=(c:number):TempBand=>c<=10?'cold':c<=16?'cool':c<=28?'mild':c<=33?'warm':'hot';
export const isCold=(w:World)=>activeWeather(w)?.kind==='cold';
export const isDrought=(w:World)=>activeWeather(w)?.kind==='drought';
export const isHeatwave=(w:World)=>activeWeather(w)?.kind==='heatwave';
export const isSandstorm=(w:World)=>activeWeather(w)?.kind==='sandstorm';

export function activeWeatherEffects(w:World):string[]{
 const ev=activeWeather(w);
 if(!ev)return ['Normal travel, solar drying, and thirst','Full stream replenishment and heat recovery'];
 if(ev.kind==='cold')return [
  `Heavy overnight heat loss & reduced solar charge (${weatherSeverityLabel(ev.severity).toLowerCase()})`,
  w.coldFuelBackup?'Backup hearth fuel ON · burns brushwood to warm cold homes':'Backup hearth fuel OFF · enable in ledger to burn brushwood',
 ];
 if(ev.kind==='drought')return ['Stream replenishment halted (0/hr)','Higher cistern evaporation (+25%)'];
 if(ev.kind==='heatwave')return [
  `Higher thirst (+${Math.round(35*ev.severity)}%) and outdoor fatigue (+${Math.round(45*ev.severity)}%)`,
  'Shade cuts heatwave thirst and fatigue penalties by 65%',
 ];
 return [
  `Dust slows walking & hauling (−${Math.round(15*ev.severity)}% speed)`,
  `Dust dims solar drying (−${Math.round(22*ev.severity)}% rack drying)`,
 ];
}

export const effectiveStreamFlow=(w:World)=>isDrought(w)?0:Math.max(0,w.streamFlow);

export function droughtDaysRemaining(w:World){
 const ev=activeWeather(w);
 if(ev?.kind!=='drought')return 0;
 const endHours=(ev.startDay+ev.duration-1)*24;
 return Math.max(0,(endHours-w.time/HOUR)/24);
}

export const nextCold=(w:World)=>{
 if(isCold(w))return 0;
 const d=day(w);
 for(let c=1;c<200;c++){const ev=weatherEventForCycle(c);if(ev.kind==='cold'&&ev.startDay>d)return ev.startDay-d;}
 return 0;
};

export const clock=(w:World)=>`${String(Math.floor(hour(w))).padStart(2,'0')}:${String(Math.floor(hour(w)%1*60)).padStart(2,'0')}`;
