import dotenv from 'dotenv';
import app from './app.js';
import { isSupabaseConfigured } from './config/db.js';
import SYSTEM_CONFIG from './config/systemConfig.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log('====================================================');
  console.log(`CloudPilot Backend API running on port ${PORT}`);
  console.log(`Health endpoint: http://localhost:${PORT}/health`);
  console.log(
    `Cluster spec: ${SYSTEM_CONFIG.PHYSICAL_HOSTS} hosts | ${SYSTEM_CONFIG.PHYSICAL_CPU_CORES_PER_HOST} pCPU -> ${SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST} vCPU (${SYSTEM_CONFIG.CPU_OVERCOMMIT_RATIO}x) | ${SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST} GB RAM`
  );
  console.log(
    `Supabase configured: ${isSupabaseConfigured() ? 'YES' : 'NO (create backend/.env from .env.example)'}`
  );
  console.log('====================================================');
});
