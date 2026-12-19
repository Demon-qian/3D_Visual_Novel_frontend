import type { components } from './schema';
import { request } from './client';
import { isCurrentPlaythroughResponse, isPlaythroughState } from './guards';

export type PlaythroughState = components['schemas']['PlaythroughStateDto'];
export type CurrentPlaythroughResponse =
  components['schemas']['CurrentPlaythroughResponseDto'];
export type EnterLocationRequest = components['schemas']['EnterLocationDto'];
export type InteractTriggerRequest = components['schemas']['InteractTriggerDto'];
export type SubmitChoiceRequest = components['schemas']['SubmitChoiceDto'];

export function fetchCurrentPlaythrough(
  signal?: AbortSignal,
): Promise<CurrentPlaythroughResponse> {
  return request<CurrentPlaythroughResponse>('/playthroughs/current', {
    method: 'GET',
    signal,
    guard: isCurrentPlaythroughResponse,
  });
}

export function createPlaythrough(
  signal?: AbortSignal,
): Promise<PlaythroughState> {
  return request<PlaythroughState>('/playthroughs/new', {
    method: 'POST',
    signal,
    guard: isPlaythroughState,
  });
}

export function enterLocation(
  body: EnterLocationRequest,
  signal?: AbortSignal,
): Promise<PlaythroughState> {
  return request<PlaythroughState>('/playthroughs/enter-location', {
    method: 'POST',
    body,
    signal,
    guard: isPlaythroughState,
  });
}

export function interactTrigger(
  triggerId: string,
  body: InteractTriggerRequest,
  signal?: AbortSignal,
): Promise<PlaythroughState> {
  return request<PlaythroughState>(
    `/triggers/${encodeURIComponent(triggerId)}/interact`,
    {
      method: 'POST',
      body,
      signal,
      guard: isPlaythroughState,
    },
  );
}

export function submitChoice(
  body: SubmitChoiceRequest,
  signal?: AbortSignal,
): Promise<PlaythroughState> {
  return request<PlaythroughState>('/playthroughs/current/choices', {
    method: 'POST',
    body,
    signal,
    guard: isPlaythroughState,
  });
}
