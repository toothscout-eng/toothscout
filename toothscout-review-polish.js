/* Additive ToothScout presentation layer. No database writes. */
(() => {
  'use strict';
  const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const root=document.documentElement;
  const formatMonth=(v)=>{const m=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(v.trim());return m?MONTHS[Number(m[2])-1]+' '+m[1]:null};
  const statuses=[
    {test:/resubmitted|nurse response received|new information received/i,kind:'returned',label:'New information received'},
    {test:/awaiting nurse|amendments required|corrections requested|action required/i,kind:'waiting',label:'Awaiting nurse response'},
    {test:/rejected/i,kind:'rejected',label:'Rejected'},
    {test:/approved|ready for approval/i,kind:'approved',label:'Ready for approval'},
    {test:/in review|under review/i,kind:'review',label:'Under review'},
    {test:/submitted|new application/i,kind:'new',label:'New application'}
  ];
  function polish(){
    document.querySelectorAll('.tc-item').forEach(card=>{
      const badge=card.querySelector('.tc-light');
      if(!badge)return;
      const resubmitted=/resubmitted/i.test(badge.textContent||'');
      card.querySelectorAll('.tc-instruction').forEach(note=>{note.hidden=resubmitted;});
    });
    // Format only reference answer value elements, never inputs, source data or correspondence.
    document.querySelectorAll('.ts-review-section').forEach(section=>{
      const heading=section.querySelector('summary')?.textContent||'';
      if(!/professional references/i.test(heading))return;
      section.querySelectorAll('.ts-review-body *').forEach(el=>{
        if(el.children.length||el.closest('textarea,select,button,pre,code,.tc-thread'))return;
        const v=el.textContent?.trim()||'';
        const pretty=formatMonth(v);
        if(pretty&&el.dataset.tsMonthFormatted!=='yes'){el.textContent=pretty;el.dataset.tsMonthFormatted='yes';}
      });
    });
    // Distinguish new resubmissions from waiting states in application summary.
    document.querySelectorAll('.ts-queue-grid > *, .ts-queue-card').forEach(card=>{
      const text=card.textContent||'';
      const tag=card.querySelector('.ts-queue-status, .ts-status, .ts-queue-badge, [class*="status-badge"]');
      if(!tag)return;
      const matched=statuses.find(s=>s.test.test(text));
      if(!matched)return;
      tag.classList.add('ts-live-badge');
      for(const s of statuses)tag.classList.remove('ts-live-'+s.kind);
      tag.classList.add('ts-live-'+matched.kind);
      tag.textContent=matched.label;
    });
  }
  let pending=false;
  const schedule=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;polish();});};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
  const obs=new MutationObserver(schedule);
  obs.observe(document.body||document.documentElement,{subtree:true,childList:true});
})();
