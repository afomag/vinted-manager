// Apply the preferred palette before CSS loads, including when storage is unavailable.
(()=>{
  const system=matchMedia('(prefers-color-scheme: dark)');
  let preference,installEvent;
  try{preference=localStorage.getItem('acervo-theme');}catch{}
  function apply(){
    const dark=preference?preference==='dark':system.matches;
    document.documentElement.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name=theme-color]').content=dark?'#19191b':'#fafaf8';
    const toggle=document.querySelector('#theme');
    if(!toggle)return;
    toggle.setAttribute('aria-pressed',dark);
    toggle.title=dark?'Usar modo claro':'Usar modo escuro';
    toggle.querySelector('use').setAttribute('href','/icons.svg#'+(dark?'sun':'moon'));
  }
  apply();
  system.addEventListener('change',apply);
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    installEvent=event;
    const button=document.querySelector('#install');
    if(button)button.hidden=false;
  });
  document.addEventListener('DOMContentLoaded',()=>{
    apply();
    document.querySelector('.skip').onclick=()=>document.querySelector('#app').focus();
    document.querySelector('#top').onclick=()=>{
      window.scrollTo(0,0);
      document.querySelector('.brand').focus({preventScroll:true});
    };
    document.querySelector('#theme').onclick=()=>{
      preference=document.documentElement.dataset.theme==='dark'?'light':'dark';
      try{localStorage.setItem('acervo-theme',preference);}catch{}
      apply();
    };
    const button=document.querySelector('#install');
    button.hidden=!installEvent;
    button.onclick=()=>{
      installEvent?.prompt();
      installEvent=null;
      button.hidden=true;
    };
    window.addEventListener('appinstalled',()=>{button.hidden=true;installEvent=null;});
    if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  });
})();
