require('dotenv/config');
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';

const bootLog = (...args: any[]) => {
  if (process.env.BOOT_DEBUG === 'true') console.log(...args);
};

bootLog('App: carregar auth routes');
const authRoutes = require('./routes/auth').default;
bootLog('App: auth routes carregadas');
bootLog('App: carregar middleware auth');
const { requireAuth, guardWrite } = require('./middleware/auth');
bootLog('App: middleware auth carregado');
bootLog('App: carregar middleware audit');
const { auditRoutes } = require('./middleware/auditMiddleware');
bootLog('App: middleware audit carregado');
bootLog('App: carregar share routes');
const { sharePublicRouter, sharePrivateRouter } = require('./routes/share');
bootLog('App: share routes carregadas');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = [
  process.env.APP_URL,
  'http://localhost:3000',
].filter(Boolean) as string[];

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) callback(null, true);
    else callback(null, false);
  },
  credentials: true,
}));
app.use(express.json());

const frontendPath = path.join(process.cwd(), 'src', 'frontend');
const appPath = path.join(frontendPath, 'app');
const sendReactApp = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Só servir a SPA quando é uma navegação do browser (Accept: text/html).
  // Pedidos fetch() da própria SPA para a API trazem Accept: */* ou application/json
  // e devem cair nos routers de API registados mais à frente.
  const accept = String(req.headers.accept || '');
  if (!accept.includes('text/html')) return next();
  const indexHtml = path.join(appPath, 'index.html');
  res.sendFile(indexHtml, (err) => { if (err) next(); });
};
app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.use('/assets', express.static(path.join(frontendPath, 'assets')));

// Novo frontend React em /app — servir estaticamente e fazer fallback SPA para index.html
app.use('/app', express.static(appPath));
app.get(/^\/app(\/.*)?$/, (_req, res, next) => {
  sendReactApp(_req, res, next);
});

app.get('/api/config', (_req, res) => {
  res.json({
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
  });
});

// Páginas públicas
app.get('/login', (_req, res) => {
  sendReactApp(_req, res, () => res.status(404).end());
});
app.get('/set-password', (_req, res) => {
  res.sendFile(path.join(frontendPath, 'set-password.html'));
});
app.get('/reset-password', (_req, res) => {
  res.sendFile(path.join(frontendPath, 'reset-password.html'));
});
app.get('/forgot-password', (_req, res) => {
  res.sendFile(path.join(frontendPath, 'forgot-password.html'));
});

// O novo frontend React é a entrada principal; /app continua como alias.
app.get('/', sendReactApp);
app.get(/^\/(login|admin|despesas|receitas|processos|tesouraria|inventario|entidades|rh|relatorios|partilhas|ia)(\/.*)?$/, sendReactApp);

// Partilha publica de processos — a página é servida pelo React, os endpoints de dados
// ficam em /share/evento/:token/{access,session,anexo/...,download,relatorio}
app.get('/share/evento/:token', (req, res, next) => {
  // O router público lida com /:token/access (POST), /:token/session (GET), etc.
  // Para o GET simples da página, servimos a SPA.
  if (req.method !== 'GET') return next();
  sendReactApp(req, res, next);
});
app.use('/share', sharePublicRouter);

// Página pública do item (destino do QR das etiquetas de inventário)
const { inventarioPublicRouter } = require('./routes/inventario');
app.get('/item/:codigo', (_req, res) => {
  res.sendFile(path.join(frontendPath, 'item.html'));
});
app.use('/item-info', inventarioPublicRouter);

// Relógio de ponto (público — autenticado por PIN)
const { pontoPublicRouter } = require('./routes/ponto');
app.get('/ponto', (_req, res) => {
  res.sendFile(path.join(frontendPath, 'ponto.html'));
});
app.use('/ponto/api', pontoPublicRouter);

// Rotas públicas de autenticação (com rate limiting)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Demasiadas tentativas. Tente novamente mais tarde.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/auth/login', authLimiter);
app.use('/auth/forgot-password', authLimiter);
app.use('/auth/reset-password', authLimiter);
app.use('/auth', authRoutes);

// Integração Young-Link (auth própria via API key, antes do requireAuth)
bootLog('App: carregar integração Young-Link');
const integracaoYounglinkRoutes = require('./routes/integracaoYounglink').default;
app.use('/integrations/younglink', integracaoYounglinkRoutes);
bootLog('App: integração Young-Link carregada');

// Rotas protegidas
bootLog('App: carregar fatura routes');
const faturaRoutes = require('./routes/fatura').default;
bootLog('App: fatura routes carregadas');
bootLog('App: carregar evento routes');
const eventoRoutes = require('./routes/evento').default;
bootLog('App: evento routes carregadas');
bootLog('App: carregar receita routes');
const receitaRoutes = require('./routes/receita').default;
bootLog('App: receita routes carregadas');
bootLog('App: carregar movimento routes');
const movimentoRoutes = require('./routes/movimento').default;
bootLog('App: movimento routes carregadas');
bootLog('App: carregar relatorio routes');
const relatorioRoutes = require('./routes/relatorio').default;
bootLog('App: relatorio routes carregadas');
bootLog('App: carregar inventario routes');
const inventarioRoutes = require('./routes/inventario').default;
bootLog('App: inventario routes carregadas');
bootLog('App: carregar departamento routes');
const departamentoRoutes = require('./routes/departamento').default;
bootLog('App: departamento routes carregadas');
bootLog('App: carregar contaSnc routes');
const contaSncRoutes = require('./routes/contaSnc').default;
bootLog('App: contaSnc routes carregadas');
bootLog('App: carregar entidade routes');
const entidadeRoutes = require('./routes/entidade').default;
bootLog('App: entidade routes carregadas');
bootLog('App: carregar documento routes');
const documentoRoutes = require('./routes/documento').default;
bootLog('App: documento routes carregadas');
bootLog('App: carregar sncIa routes');
const sncIaRoutes = require('./routes/sncIa').default;
bootLog('App: sncIa routes carregadas');

app.use(requireAuth);
app.use(guardWrite);
app.use('/shares', sharePrivateRouter);
app.use('/faturas', auditRoutes('fatura'), faturaRoutes);
app.use('/eventos', auditRoutes('evento'), eventoRoutes);
app.use('/receitas', auditRoutes('receita'), receitaRoutes);
app.use('/movimentos', auditRoutes('movimento'), movimentoRoutes);
app.use('/relatorios', relatorioRoutes);
app.use('/inventario', auditRoutes('inventario'), inventarioRoutes);
app.use('/departamentos', auditRoutes('departamento'), departamentoRoutes);
app.use('/contas-snc', auditRoutes('contaSnc'), contaSncRoutes);
app.use('/entidades', auditRoutes('entidade'), entidadeRoutes);
app.use('/documentos', auditRoutes('documento'), documentoRoutes);
app.use('/ia-snc', auditRoutes('sncIa'), sncIaRoutes);
const pontoRoutes = require('./routes/ponto').default;
app.use('/ponto/registos', auditRoutes('ponto'), pontoRoutes);
const reciboBolsaRoutes = require('./routes/reciboBolsa').default;
app.use('/recibos-bolsa', auditRoutes('reciboBolsa'), reciboBolsaRoutes);
const encerramentoRoutes = require('./routes/encerramento').default;
app.use('/encerramentos', auditRoutes('encerramento'), encerramentoRoutes);

// Error handler global — captura erros de multer e outros middlewares
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Ficheiro demasiado grande (máx. 10 MB).' });
  }
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: 'Campo de ficheiro inesperado.' });
  }
  if (err.message?.includes('Tipo de ficheiro inválido')) {
    return res.status(400).json({ error: err.message });
  }
  console.error('Erro não tratado:', err.message || err);
  res.status(err.status || 500).json({ error: err.message || 'Erro interno' });
});

export default app;
