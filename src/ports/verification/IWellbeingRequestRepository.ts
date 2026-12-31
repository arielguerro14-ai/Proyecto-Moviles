import type { WellbeingRequest } from '../../domain/verification/entities/WellbeingRequest';

export interface IWellbeingRequestRepository {
  findById(requestId: string): Promise<WellbeingRequest | null>;
  findPendingBySeniorId(seniorId: string): Promise<WellbeingRequest | null>;
  save(request: WellbeingRequest, seniorId: string): Promise<void>;
}
