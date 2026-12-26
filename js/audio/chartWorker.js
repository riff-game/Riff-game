// Vlákno pro rozbor skladby: dostane [zvuk, obtížnost], vrátí noty
import { chart } from './chart.js';

onmessage = e => postMessage(chart(...e.data));
