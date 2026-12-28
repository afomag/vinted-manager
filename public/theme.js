// Apply the preferred palette before CSS loads, including when storage is unavailable.
(()=>{
  const system=matchMedia('(prefers-color-scheme: dark)');
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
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
  function installState(){
    const button=document.querySelector('#install');
    if(!button)return;
    if(standalone()){button.hidden=true;return;}
    button.hidden=!(installEvent||ios);
    button.textContent=ios&&!installEvent?'Adicionar ao ecrã principal':'Instalar Acervo';
  }
  apply();
  system.addEventListener('change',apply);
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    installEvent=event;
    installState();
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
    installState();
    button.onclick=()=>{
      if(installEvent){
        installEvent.prompt();
        installEvent=null;
        button.hidden=true;
        return;
      }
      if(ios){
        const dialog=document.querySelector('#dialog');
        dialog.innerHTML='<div class="spread"><h2>Instalar no iPhone</h2></div><p>No Safari, toca em Partilhar e depois em Adicionar ao ecrã principal. O Acervo abre como aplicação, com o inventário neste computador ou no alojamento privado.</p><div class="actions"><button type="button" class="dark" data-act="close">Fechar</button></div>';
        if(!dialog.open)dialog.showModal();
      }
    };
    window.addEventListener('appinstalled',()=>{installEvent=null;installState();});
    if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  });
})();
