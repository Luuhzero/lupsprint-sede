const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// URL do Webhook do seu n8n para receber comandos vindos do painel (opcional, configurar nas variáveis de ambiente do Easypanel)
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || '';

// Configuração Modular dos Agentes (Para adicionar novos agentes, basta duplicar um bloco aqui!)
const estadoAgentes = {
  maine: {
    id: 'maine',
    nome: 'Maine',
    cargo: 'COO / Gerente',
    cor: '#3b82f6',
    cabelo: '#1e293b',
    mesa: { x: 180, y: 170 },
    status: 'idle', // 'idle' | 'trabalhando' | 'aguardando'
    tarefaAtual: 'Monitorando operações da LupsPrint 3D',
    ultimaEntrega: 'Triagem e delegação de produtos Shopee',
    historico: ['Sistema iniciado e conectado ao n8n'],
    atualizadoEm: new Date().toISOString()
  },
  nami: {
    id: 'nami',
    nome: 'Nami',
    cargo: 'Gestão & Operações',
    cor: '#f97316',
    cabelo: '#ea580c',
    mesa: { x: 430, y: 170 },
    status: 'idle',
    tarefaAtual: 'Organizando quadro de missões',
    ultimaEntrega: 'Sincronização de tarefas no painel',
    historico: ['Painel Kanban atualizado'],
    atualizadoEm: new Date().toISOString()
  },
  leo: {
    id: 'leo',
    nome: 'Leo',
    cargo: 'Copywriter & SEO',
    cor: '#10b981',
    cabelo: '#0f172a',
    mesa: { x: 180, y: 390 },
    status: 'idle',
    tarefaAtual: 'Aguardando briefings de anúncios ou roteiros',
    ultimaEntrega: 'SEO e Descrição: Suporte de Mouse PLA',
    historico: ['Modo de entrega flexível ativado'],
    atualizadoEm: new Date().toISOString()
  }
};

const logsGlobais = [
  { hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), texto: 'Sede LupsPrint 3D online e pronta.' }
];

// 1. ENDPOINT PARA O N8N ATUALIZAR UM AGENTE
// POST /api/status  -> Body: { "agente": "leo", "status": "trabalhando", "mensagem": "Criando SEO..." }
app.post('/api/status', (req, res) => {
  const { agente, status, mensagem, entrega } = req.body;
  const id = (agente || '').toLowerCase().trim();

  if (!estadoAgentes[id]) {
    return res.status(404).json({ erro: `Agente '${id}' não encontrado na sede.` });
  }

  const ag = estadoAgentes[id];
  if (status) ag.status = status; // 'idle', 'trabalhando', 'aguardando'
  if (mensagem) ag.tarefaAtual = mensagem;
  if (entrega) ag.ultimaEntrega = entrega;
  ag.atualizadoEm = new Date().toISOString();

  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const registro = `[${hora}] ${mensagem || status}`;
  ag.historico.unshift(registro);
  if (ag.historico.length > 8) ag.historico.pop();

  logsGlobais.unshift({ hora, texto: `${ag.nome}: ${mensagem || status}` });
  if (logsGlobais.length > 15) logsGlobais.pop();

  // Volta automaticamente para 'idle' (café/lounge) após 45s se o n8n esquecer de mandar o 'idle' final
  if (status === 'trabalhando') {
    clearTimeout(ag._timer);
    ag._timer = setTimeout(() => {
      ag.status = 'idle';
      ag.tarefaAtual = 'Livre na copa / lounge';
    }, 45000);
  }

  res.json({ ok: true, agente: ag });
});

// 2. ENDPOINT PARA A INTERFACE LER O ESTADO EM TEMPO REAL
app.get('/api/estado', (req, res) => {
  res.json({ agentes: estadoAgentes, logs: logsGlobais });
});

// 3. ENDPOINT DO CHAT DA SEDE -> ENVIA PARA O N8N
app.post('/api/comando', async (req, res) => {
  const { destinatario, texto } = req.body;
  if (!texto) return res.status(400).json({ erro: 'Texto vazio' });

  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  logsGlobais.unshift({ hora, texto: `CEO -> ${destinatario.toUpperCase()}: ${texto}` });

  // Anima imediatamente o agente alvo na tela enquanto o n8n processa
  const alvo = destinatario === 'todos' ? 'maine' : destinatario;
  if (estadoAgentes[alvo]) {
    estadoAgentes[alvo].status = 'trabalhando';
    estadoAgentes[alvo].tarefaAtual = `Processando: "${texto.slice(0, 40)}..."`;
  }

  if (!N8N_WEBHOOK_URL) {
    return res.json({
      ok: true,
      resposta: 'Comando recebido na sede! Configure a variável N8N_WEBHOOK_URL no Easypanel para encaminhar ao n8n.'
    });
  }

  try {
    const resp = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origem: 'sede_web',
        destinatario,
        mensagem: `${destinatario !== 'todos' ? destinatario + ', ' : ''}${texto}`
      })
    });
    const data = await resp.text();
    res.json({ ok: true, resposta: data || 'Enviado ao n8n!' });
  } catch (err) {
    res.status(500).json({ ok: false, erro: 'Falha ao conectar no webhook do n8n: ' + err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Sede LupsPrint 3D rodando na porta ${PORT}`));
