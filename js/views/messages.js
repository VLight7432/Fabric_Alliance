// js/views/messages.js
// Vue : messagerie (mode démo)

const MessagesView = {
  render() {
    document.getElementById('view-messages').innerHTML = `
      <div class="inner">
        <div class="page-header"><div class="page-header-left"><h1>Messages</h1><p>Vos conversations avec fournisseurs et experts (démo)</p></div></div>
        <div class="grid-2">
          <div class="panel" style="max-height:60vh;overflow-y:auto">
            ${[
              {name:'Méca Precision SAS',msg:'Votre commande #CMD-1047 est expédiée.',time:'10:24',unread:true},
              {name:'Pierre Marchetti',msg:'Je suis disponible pour votre analyse.',time:'Hier',unread:true},
              {name:'LaserCut Bretagne',msg:'Devis envoyé pour votre besoin.',time:'Lun',unread:false}
            ].map((c,i)=>`
              <div style="display:flex;gap:12px;padding:14px;border-bottom:1px solid var(--border);cursor:pointer;transition:background .15s;${i===0?'background:var(--card2)':''}" onclick="MessagesView.selectConv(this)">
                <div class="avatar avatar-sm" style="background:var(--card3)">🏭</div>
                <div style="flex:1;min-width:0">
                  <div style="display:flex;justify-content:space-between;margin-bottom:3px">
                    <span style="font-size:13px;font-weight:600">${c.name}</span>
                    <span style="font-size:10px;color:var(--text3);font-family:var(--font-mono)">${c.time}</span>
                  </div>
                  <div style="font-size:12px;color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.msg}</div>
                </div>
                ${c.unread?'<div style="width:8px;height:8px;border-radius:50%;background:var(--orange);margin-top:5px;flex-shrink:0"></div>':''}
              </div>`).join('')}
          </div>
          <div class="panel" style="display:flex;flex-direction:column;height:60vh">
            <div style="font-family:var(--font-display);font-size:14px;font-weight:700;margin-bottom:16px;padding-bottom:10px;border-bottom:1px solid var(--border)">🏭 Méca Precision SAS</div>
            <div style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-bottom:10px">
              <div style="background:var(--card2);border-radius:10px 10px 10px 0;padding:10px 14px;max-width:80%;font-size:13px;color:var(--text2)">Bonjour, votre commande #CMD-1047 (Roulements SKF ×1000) a été préparée et expédiée.</div>
              <div style="background:var(--orange-soft);border-radius:10px 10px 0 10px;padding:10px 14px;max-width:80%;align-self:flex-end;font-size:13px">Parfait, merci ! Quel est le numéro de suivi ?</div>
              <div style="background:var(--card2);border-radius:10px 10px 10px 0;padding:10px 14px;max-width:80%;font-size:13px;color:var(--text2)">N° de suivi DHL : 1234567890. Livraison prévue demain avant 13h.</div>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border)">
              <input class="form-control" style="flex:1" placeholder="Votre message…" id="msg-input" onkeydown="if(event.key==='Enter')MessagesView.send()">
              <button class="btn btn-primary" onclick="MessagesView.send()">Envoyer</button>
            </div>
          </div>
        </div>
      </div>`;
  },
  selectConv(el) {
    document.querySelectorAll('#view-messages [onclick]').forEach(e=>e.style.background='');
    el.style.background='var(--card2)';
  },
  send() {
    const inp = document.getElementById('msg-input');
    if (!inp.value.trim()) return;
    Utils.toast('💬 Message envoyé (démo)');
    inp.value = '';
  }
};
