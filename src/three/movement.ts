export interface MoveInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

/** 单帧最大推进时间；卡顿、切后台或时间戳异常时防止瞬移。 */
export const MAX_FRAME_DELTA_SECONDS = 0.1;
export const MAX_PITCH = 1.48;
export const LOOK_SENSITIVITY = 0.0022;
export const MOVE_SPEED = 4;
/** Shift 奔跑倍率；子步碰撞（MAX_SUBSTEP=0.15）保证高速下不穿墙。 */
export const SPRINT_MULTIPLIER = 1.8;

export function createMoveInput(): MoveInput {
  return { forward: false, backward: false, left: false, right: false };
}

/** 当前帧移动速度：按住 Shift 奔跑时按 SPRINT_MULTIPLIER 放大。 */
export function resolveMoveSpeed(sprinting: boolean, baseSpeed: number = MOVE_SPEED): number {
  return sprinting ? baseSpeed * SPRINT_MULTIPLIER : baseSpeed;
}

export function clampFrameDelta(deltaSeconds: number): number {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return 0;
  }
  return Math.min(deltaSeconds, MAX_FRAME_DELTA_SECONDS);
}

export function applyLook(
  yaw: number,
  pitch: number,
  movementX: number,
  movementY: number,
  sensitivity: number = LOOK_SENSITIVITY,
): { yaw: number; pitch: number } {
  if (
    !Number.isFinite(movementX) ||
    !Number.isFinite(movementY) ||
    !Number.isFinite(sensitivity)
  ) {
    return { yaw, pitch };
  }
  const nextYaw = yaw - movementX * sensitivity;
  const nextPitch = Math.min(
    Math.max(pitch - movementY * sensitivity, -MAX_PITCH),
    MAX_PITCH,
  );
  return { yaw: nextYaw, pitch: nextPitch };
}

/**
 * 相机 yaw=0 朝 -Z；前进方向 (-sin(yaw), -cos(yaw))，右移方向 (cos(yaw), -sin(yaw))。
 * 斜向移动按单位向量归一，避免斜走加速。
 */
export function computeMoveDelta(
  input: MoveInput,
  yaw: number,
  deltaSeconds: number,
  speed: number = MOVE_SPEED,
): { dx: number; dz: number } {
  const forward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (forward === 0 && strafe === 0) {
    return { dx: 0, dz: 0 };
  }
  const dx = -Math.sin(yaw) * forward + Math.cos(yaw) * strafe;
  const dz = -Math.cos(yaw) * forward - Math.sin(yaw) * strafe;
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length === 0) {
    return { dx: 0, dz: 0 };
  }
  const distance = speed * clampFrameDelta(deltaSeconds);
  if (distance <= 0) {
    return { dx: 0, dz: 0 };
  }
  return { dx: (dx / length) * distance, dz: (dz / length) * distance };
}
