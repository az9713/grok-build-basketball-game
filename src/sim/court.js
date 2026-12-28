// NBA regulation court, in metres. Origin is centre court.
export const FT = 0.3048;
export const COURT_L = 94 * FT;
export const COURT_W = 50 * FT;
export const HALF_L = COURT_L / 2;
export const HALF_W = COURT_W / 2;
export const HOOP_Y = 10 * FT;
export const HOOP_R = 9 * 0.0254;
export const RIM_TUBE = 0.009;
export const BALL_R = 0.119;
export const BACKBOARD_FROM_BASELINE = 4 * FT;
export const HOOP_FROM_BASELINE = 5.25 * FT;
export const BOARD_W = 6 * FT;
export const BOARD_H = 3.5 * FT;
export const BOARD_BOTTOM = HOOP_Y - 0.15;
export const BOARD_TOP = BOARD_BOTTOM + BOARD_H;
export const FT_FROM_BASELINE = 19 * FT;
export const KEY_W = 16 * FT;
export const THREE_R = 23.75 * FT;
export const THREE_CORNER = 22 * FT;
export const CENTER_R = 6 * FT;
export const DT = 1 / 60;
export const G = 9.81;

export function hoopX(attackDir) {
  return attackDir * (HALF_L - HOOP_FROM_BASELINE);
}

export function boardX(attackDir) {
  return attackDir * (HALF_L - BACKBOARD_FROM_BASELINE);
}

export function baselineX(attackDir) {
  return attackDir * HALF_L;
}
