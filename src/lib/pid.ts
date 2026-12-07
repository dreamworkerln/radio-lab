/** Normalized mass-spring-damper: mass=1, damping=.8, stiffness=1.
 * Controller: parallel PID, derivative of measured error, no saturation.
 * Reference is constant from t=0; initialize previous error to avoid an artificial first-sample kick.
 * Semi-implicit Euler updates velocity then position; dt=.01 s.
 */
export type PidConfig={kp:number;ki:number;kd:number;target:number;disturbance:number};
export type PidPoint={t:number;y:number;v:number;error:number;p:number;i:number;d:number;u:number;load:number};
export const PID_DT=.01, PID_DURATION=20, PID_LOAD_TIME=10;
export const PID_DEFAULT:PidConfig={kp:4,ki:2,kd:2,target:1,disturbance:0};
export function simulatePid(cfg:PidConfig):PidPoint[]{
  if(Object.values(cfg).some(v=>!Number.isFinite(v))||cfg.kp<0||cfg.ki<0||cfg.kd<0)throw new RangeError('Expected finite gains and non-negative Kp, Ki, Kd');
  let y=0,v=0,integral=0,prevError=cfg.target;
  const points:PidPoint[]=[];
  for(let n=0;n<=Math.round(PID_DURATION/PID_DT);n++){
    const t=n*PID_DT,error=cfg.target-y;
    integral+=error*PID_DT;
    const p=cfg.kp*error,i=cfg.ki*integral,d=cfg.kd*(error-prevError)/PID_DT,u=p+i+d;
    const load=t>=PID_LOAD_TIME?cfg.disturbance:0;
    points.push({t,y,v,error,p,i,d,u,load});
    v+=PID_DT*(u+load-.8*v-y);y+=PID_DT*v;prevError=error;
  }
  return points;
}
