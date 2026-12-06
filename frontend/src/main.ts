import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { bootstrapVehicleScenario } from './api/handover-service'
import './styles/global.css'

// 幂等播种 V18/V19 车辆换班核验情景（接管签条/会话/旧受理案）。
bootstrapVehicleScenario()

const app = createApp(App)
app.use(router)
app.mount('#app')
