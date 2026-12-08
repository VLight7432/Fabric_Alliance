// js/views/messages.js

const MessagesView = {
  selectedId: null,

  async render() {
    DemoStore.initialize();
    let remoteMode = false;
    let session = null;
    try {
      session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const remote = await API.getConversations();
        DB.conversations = remote.map(conversation => ({
          ...conversation,
          id: conversation.id,
          subject: conversation.context_type
            ? `${conversation.context_type === 'order' ? 'Commande' : conversation.context_type === 'mission' ? 'Mission' : 'Capacité'} · ${conversation.context_id || 'dossier'}`
            : 'Conversation',
          updatedAt: conversation.last_message_at || conversation.created_at,
          remote: true,
        }));
        remoteMode = true;
      }
    } catch (error) {
      Utils.log('error', 'messages.load_conversations', { message: error?.message || String(error) });
      Utils.toast('Messagerie locale utilisée : synchronisation indisponible.', 'error');
    }
    const conversations = [...DB.conversations].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    this.selectedId = conversations.some(item => item.id === this.selectedId) ? this.selectedId : conversations[0]?.id;
    const selected = conversations.find(item => item.id === this.selectedId);
    let messages = (DB.messages || []).filter(item => item.conversationId === selected?.id);
    if (remoteMode && selected) {
      try {
        const remoteMessages = await API.getMessages(selected.id);
        messages = remoteMessages.map(message => ({
          ...message,
          conversationId: message.conversation_id,
          senderId: message.sender_id,
          body: message.content,
        }));
        DB.messages = [
          ...(DB.messages || []).filter(item => item.conversationId !== selected.id),
          ...messages,
        ];
      } catch (error) {
        Utils.log('error', 'messages.load_messages', { message: error?.message || String(error), conversationId: selected.id });
      }
    }
    const remoteCounterpart = selected
      ? [selected.participant1, selected.participant2]
        .find(participant => participant && participant.id !== session?.user?.id)
      : null;
    const counterpart = remoteCounterpart || (App.isProviderRole() ? DemoStore.buyer : DemoStore.supplier);
    const currentUserId = session?.user?.id || DemoStore.account().id;

    document.getElementById('view-messages').innerHTML = `
      <div class="inner">
        <div class="page-header">
          <div class="page-header-left"><h1>Messages</h1><p>Échanges contextualisés par commande, capacité ou mission.</p></div>
          ${selected?.caseId ? `<button class="btn btn-ghost" data-route="workflow" data-case-id="${Utils.safeAttr(selected.caseId)}">Ouvrir le dossier RFQ →</button>` : ''}
        </div>
        <div class="grid-2 messages-layout">
          <div class="panel conversation-list">
            ${conversations.map(conversation => {
              const last = (DB.messages || []).filter(message => message.conversationId === conversation.id).at(-1);
              return `<div class="message-conversation ${conversation.id === selected?.id ? 'is-selected' : ''}" data-message-conversation="${Utils.safeAttr(conversation.id)}" tabindex="0">
                <div class="avatar avatar-sm">FA</div>
                <div class="message-conversation-content">
                  <div class="message-conversation-subject">${Utils.safeText(conversation.subject)} ${conversation.caseId ? '<span class="badge badge-teal">Dossier</span>' : ''}</div>
                  <div class="message-conversation-preview">${Utils.safeText(last?.body || 'Aucun message')}</div>
                </div>
              </div>`;
            }).join('')}
          </div>
          <div class="panel conversation-thread">
            <div class="conversation-thread-header">
              ${Utils.safeText(selected?.subject || 'Messages')}
              <div class="conversation-thread-context"><span class="badge badge-gray">${selected?.caseId ? 'RFQ / consultation' : selected?.subject?.includes('Commande') ? 'Commande' : selected?.subject?.includes('Mission') ? 'Mission expertise' : 'Mise en relation'}</span> ${selected?.caseId ? `<button class="btn btn-ghost btn-sm" data-route="workflow" data-case-id="${Utils.safeAttr(selected.caseId)}">Voir le dossier</button>` : ''}</div>
            </div>
            <div class="conversation-thread-messages">
              ${messages.map(message => {
                const mine = message.senderId === currentUserId;
                return `<div class="message-bubble ${mine ? 'mine' : ''}">${Utils.safeText(message.body)}</div>`;
              }).join('')}
            </div>
            <div class="message-composer">
              <input class="form-control" placeholder="Message à ${Utils.safeText(counterpart.company)}…" id="msg-input" data-message-input>
              <button class="btn btn-primary" data-message-action="send">Envoyer</button>
            </div>
          </div>
        </div>
      </div>`;
  },

  selectConv(id) {
    this.selectedId = id;
    this.render();
  },

  async send() {
    const input = document.getElementById('msg-input');
    const conversation = (DB.conversations || []).find(item => item.id === this.selectedId);
    const body = input?.value?.trim();
    if (!conversation || !body) return;
    try {
      const session = typeof Auth !== 'undefined' ? await Auth.getSession() : null;
      if (session && conversation.remote && typeof SupabaseConfig !== 'undefined' && SupabaseConfig.isConfigured() && typeof API !== 'undefined') {
        const result = await API.sendMessage(conversation.id, body);
        if (result && result.conversationMetadataUpdated === false) {
          Utils.toast('Message envoyé, mais le résumé de la conversation n’a pas pu être actualisé.', 'error');
        }
      } else if (!DemoStore.sendMessage({ subject: conversation.subject, body })) {
        return;
      }
      App.buildSidebar();
      await this.render();
    } catch (error) {
      Utils.log('error', 'messages.send', { message: error?.message || String(error), conversationId: conversation.id });
      Utils.toast('Le message n’a pas pu être envoyé.', 'error');
    }
  },
};
