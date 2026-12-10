const express = require('express');
const path = require('path');
const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// URL do Webhook de Produção do n8n (ajuste via variável de ambiente N8N_WEBHOOK_URL no EasyPanel se necessário)
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'https://seu-n8n.easypanel.host/webhook/lupsprint-sede';

const agentes = {
  maine: {
    id: 'maine',
    nome: 'Maine',
    cargo: 'COO / Gerente',
    status: 'idle',
    tarefaAtual: 'Aguardando ordens',
    ultimaEntrega: 'Sistema operacional pronto.',
    falaRapida: '',
    falaTimestamp: 0,
    historico: ['Sistema iniciado e conectado ao n8n']
  },
  nami: {
    id: 'nami',
    nome: 'Nami',
    cargo: 'Gestão & Planilhas',
    status: 'idle',
    tarefaAtual: 'Aguardando ordens',
    ultimaEntrega: 'Planilha de missões sincronizada.',
    falaRapida: '',
    falaTimestamp: 0,
    historico: ['Sistema iniciado e conectado ao n8n']
  },
  leo: {
    id: 'leo',
    nome: 'Leo',
    cargo: 'Copywriter & Criação',
    status: 'idle',
    tarefaAtual: 'Aguardando ordens',
    ultimaEntrega: 'Pronto para redigir copys e roteiros.',
    falaRapida: '',
    falaTimestamp: 0,
    historico: ['Sistema iniciado e conectado ao n8n']
  }
};

const logs = [
  `[${horaAtual()}] Sistema LupsPrint 3D conectado e pronto.`
];

const entregas = [];
let proximoIdEntrega = 1;

function horaAtual() {
  return new Date().toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function registrarLog(texto) {
  logs.unshift(`[${horaAtual()}] ${texto}`);
  if (logs.length > 60) logs.pop();
}

// Estado geral para o frontend
app.get('/api/estado', (req, res) => {
  const naoLidas = entregas.filter(e => !e.lida).length;
  res.json({
    agentes,
    logs,
    totalEntregas: entregas.length,
    naoLidas
  });
});

// Lista completa da Central de Entregas
app.get('/api/entregas', (req, res) => {
  res.json({ entregas });
});

// Marcar todas as entregas como lidas
app.post('/api/entregas/lidas', (req, res) => {
  entregas.forEach(e => { e.lida = true; });
  res.json({ ok: true });
});

// Atualização de status vinda do n8n
app.post('/api/status', (req, res) => {
  const {
    agente,
    status,
    tarefaAtual,
    ultimaEntrega,
    resumoChat,
    tituloEntrega,
    imagemUrl
  } = req.body;

  const chave = (agente || '').toLowerCase().trim();
  if (!agentes[chave]) {
    return res.status(404).json({ erro: `Agente '${agente}' não encontrado na sede.` });
  }

  const ag = agentes[chave];
  const hora = horaAtual();

  if (status) ag.status = status;
  if (tarefaAtual) ag.tarefaAtual = tarefaAtual;

  if (status === 'idle') {
    const falaCurta =
      resumoChat ||
      (chave === 'maine'
        ? 'Pronto, chefe! Demanda coordenada e entregue.'
        : chave === 'nami'
        ? 'Pronto, chefe! Planilha atualizada.'
        : 'Tá na mão, chefe! Material finalizado.');

    ag.falaRapida = falaCurta;
    ag.falaTimestamp = Date.now();

    if (ultimaEntrega && ultimaEntrega.trim() !== '') {
      ag.ultimaEntrega = ultimaEntrega;
      const novaEntrega = {
        id: proximoIdEntrega++,
        agente: chave,
        agenteNome: ag.nome,
        cargo: ag.cargo,
        titulo: tituloEntrega || tarefaAtual || `Entrega #${proximoIdEntrega - 1} — ${ag.nome}`,
        resumo: falaCurta,
        conteudo: ultimaEntrega,
        imagemUrl: imagemUrl || null,
        dataHora: `${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} às ${hora}`,
        lida: false
      };
      entregas.unshift(novaEntrega);
      if (entregas.length > 50) entregas.pop();

      registrarLog(`${ag.nome.toUpperCase()}: ${falaCurta} [Dossiê #${novaEntrega.id}]`);
    } else {
      registrarLog(`${ag.nome.toUpperCase()}: ${falaCurta}`);
    }

    ag.historico.unshift(`[${hora}] ${falaCurta}`);
    if (ag.historico.length > 15) ag.historico.pop();
  } else if (status === 'trabalhando') {
    ag.falaRapida = 'Na bancada, chefe!';
    ag.falaTimestamp = Date.now();
    registrarLog(`${ag.nome.toUpperCase()}: Iniciando — ${tarefaAtual || 'Nova demanda'}`);
  }

  res.json({ ok: true, agente: ag });
});

// Envio de ordem da Sede Web para o n8n
app.post('/api/ordem', async (req, res) => {
  const { destinatario, mensagem } = req.body;
  if (!mensagem) return res.status(400).json({ erro: 'Mensagem vazia.' });

  const dest = (destinatario || 'todos').toLowerCase();
  const resumoOrdem = mensagem.length > 42 ? mensagem.slice(0, 42) + '...' : mensagem;

  // Coloca os agentes acionados em "trabalhando" imediatamente
  if (dest === 'nami') {
    agentes.nami.status = 'trabalhando';
    agentes.nami.tarefaAtual = `Processando: "${resumoOrdem}"`;
  } else if (dest === 'leo') {
    agentes.leo.status = 'trabalhando';
    agentes.leo.tarefaAtual = `Processando: "${resumoOrdem}"`;
  } else if (dest === 'maine') {
    agentes.maine.status = 'trabalhando';
    agentes.maine.tarefaAtual = `Processando: "${resumoOrdem}"`;
  } else {
    agentes.maine.status = 'trabalhando';
    agentes.maine.tarefaAtual = `Triagem: "${resumoOrdem}"`;
    if (mensagem.toLowerCase().includes('nami')) {
      agentes.nami.status = 'trabalhando';
      agentes.nami.tarefaAtual = `Processando: "${resumoOrdem}"`;
    }
    if (mensagem.toLowerCase().includes('leo')) {
      agentes.leo.status = 'trabalhando';
      agentes.leo.tarefaAtual = `Processando: "${resumoOrdem}"`;
    }
  }

  registrarLog(`CEO -> ${dest.toUpperCase()}: ${mensagem}`);

  try {
    await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origem: 'sede_web',
        destinatario: dest,
        mensagem
      })
    });
    res.json({ ok: true });
  } catch (err) {
    registrarLog(`ERRO N8N: Falha ao disparar webhook (${err.message})`);
    res.status(500).json({ erro: 'Falha ao conectar com n8n' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Sede LupsPrint 3D rodando na porta ${PORT}`);
});
