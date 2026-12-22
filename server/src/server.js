import { app } from './index.js';
import { config } from './config.js';
import { sweep } from './routes/bookings.js';

app.listen(config.port, () => console.log(`Mishwar API on http://localhost:${config.port} (agent: ${config.agent.enabled ? 'claude' : 'offline'}, demo: ${config.demo})`));
setInterval(() => sweep().catch(console.error), 5 * 60e3).unref();
