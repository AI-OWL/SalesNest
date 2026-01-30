/**
 * Scoring API Client
 * 
 * Handles session scoring with polling for transcript processing
 * Integrates with existing authFetch utility
 */

import { api } from './authFetch';

export interface ScoringResult {
  success: boolean;
  scores?: {
    overall: number;
    tonality: number;
    pacing: number;
    objection_handling: number;
    talk_listen_ratio: number;
  };
  strengths?: string[];
  improvements?: string[];
  next_steps?: string[];
  xp_awarded?: number;
  metrics?: Record<string, any>;
  error?: string;
}

/**
 * Score a training session with polling
 * Waits up to 60 seconds for transcript processing
 * 
 * @param sessionId - Training session ID
 * @param onProgress - Optional callback for progress updates
 * @returns Scoring result
 */
export async function scoreSession(
  sessionId: string,
  onProgress?: (attempt: number, maxAttempts: number, message: string) => void
): Promise<ScoringResult> {
  const maxRetries = 15;      // 15 retries
  const delayMs = 4000;       // 4 seconds between retries
  const totalWaitSeconds = (maxRetries * delayMs) / 1000;
  
  console.log(`[Scoring] Starting scoring for session: ${sessionId}`);
  console.log(`[Scoring] Will wait up to ${totalWaitSeconds}s for transcript processing`);
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    // Update progress callback
    if (onProgress) {
      const progress = Math.round((attempt / maxRetries) * 100);
      onProgress(attempt, maxRetries, `Processing transcript... ${progress}%`);
    }
    
    try {
      console.log(`[Scoring] Attempt ${attempt}/${maxRetries}`);
      
      // Use your existing authFetch API
      const result = await api.post<any>(
        `/api/scoring/sessions/${sessionId}/score`
      );
      
      // Check for success
      if (result.data && !result.error) {
        console.log(`[Scoring]  Success after ${attempt} attempts (${(attempt * delayMs) / 1000}s)`);
        
        if (onProgress) {
          onProgress(maxRetries, maxRetries, 'Completed! ');
        }
        
        return {
          success: true,
          scores: result.data.scores,
          strengths: result.data.strengths,
          improvements: result.data.improvements,
          next_steps: result.data.next_steps,
          xp_awarded: result.data.xp_awarded,
          metrics: result.data.metrics,
        };
      }
      
      // 404 means transcript not ready yet
      if (result.status === 404) {
        if (attempt < maxRetries) {
          console.log(`[Scoring] Transcript not ready, waiting ${delayMs / 1000}s before retry...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
          continue;
        } else {
          console.warn(`[Scoring]  Timeout after ${maxRetries} attempts`);
          return {
            success: false,
            error: 'Transcript processing is taking longer than expected. Please check results in a few minutes.',
          };
        }
      }
      
      // Other error
      console.error(`[Scoring] Error:`, result.error);
      return {
        success: false,
        error: result.error || 'Scoring failed',
      };
      
    } catch (error) {
      console.error(`[Scoring] Exception on attempt ${attempt}:`, error);
      
      // If last attempt, return error
      if (attempt === maxRetries) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error during scoring',
        };
      }
      
      // Otherwise, wait and retry
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  
  return {
    success: false,
    error: 'Max retries exceeded',
  };
}

/**
 * Get existing scores for a session (no polling)
 * 
 * @param sessionId - Training session ID
 * @returns Scoring result or null if not found
 */
export async function getSessionScores(sessionId: string): Promise<ScoringResult> {
  try {
    const result = await api.get<any>(`/api/scoring/sessions/${sessionId}/scores`);
    
    if (result.data?.status === 'ready' && result.data?.scores) {
      const d = result.data.scores;
      return {
        success: true,
        scores: d.scores,
        strengths: d.strengths,
        improvements: d.improvements,
        next_steps: d.next_steps,
      };
    }
    
    return {
      success: false,
      error: result.error || (result.data?.status === 'pending' ? 'Scores not ready yet' : 'Scores not found'),
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch scores',
    };
  }
}