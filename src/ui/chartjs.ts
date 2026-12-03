// Only what a bar chart needs, so the bundler can drop the rest of Chart.js. Loaded on demand by charts.ts.
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);
export { Chart };
