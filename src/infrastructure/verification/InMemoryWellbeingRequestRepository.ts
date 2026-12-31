import type { WellbeingRequest } from '../../domain/verification/entities/WellbeingRequest';
import type { IWellbeingRequestRepository } from '../../ports/verification/IWellbeingRequestRepository';

export class InMemoryWellbeingRequestRepository implements IWellbeingRequestRepository {
  private readonly requests = new Map<string, WellbeingRequest>();
  private readonly seniorIds = new Map<string, string>();

  async findById(requestId: string): Promise<WellbeingRequest | null> {
    return this.requests.get(requestId) ?? null;
  }

  async findPendingBySeniorId(seniorId: string): Promise<WellbeingRequest | null> {
    for (const [requestId, request] of this.requests) {
      if (
        this.seniorIds.get(requestId) === seniorId &&
        request.status === 'pending'
      ) {
        return request;
      }
    }
    return null;
  }

  async save(request: WellbeingRequest, seniorId: string): Promise<void> {
    this.requests.set(request.id, request);
    this.seniorIds.set(request.id, seniorId);
  }
}
