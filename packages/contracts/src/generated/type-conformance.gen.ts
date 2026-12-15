// GENERATED FILE. DO NOT EDIT. Source: docs/03-build-pack/contracts/openapi.yaml (sha256 749d4cd1dd5ea11d4083eee696b4882bf40f7a65defc2f989afc82f44908341d).
// Generators: openapi-typescript@7.13.0, orval@8.53.0, prettier@3.10.2. Regenerate with: pnpm contracts:generate
import type { output } from 'zod';
import type { components, operations } from './types.gen.js';
import type * as Z from './zod.gen.js';

/** `A`, if `A` is assignable to `B`; a compile error naming the row otherwise. */
type Sub<A extends B, B> = A;
/** The JSON body of a request body or response object. */
type JsonBody<T> = NonNullable<T> extends { content: { 'application/json': infer B } } ? B : never;
/**
 * Spec §2.7.1 normaliser: a non-required member with a `default` is required in `z.output` and optional in
 * the openapi-typescript type. K lists those members of the part.
 */
type DefaultsOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/**
 * One row per operation part and component schema: `z.output` of the generated zod schema and the
 * openapi-typescript type must be mutually assignable. `pnpm typecheck` fails at the row that disagrees.
 */
export interface TypeConformance {
  'schema Error': [
    Sub<output<typeof Z.Error>, components['schemas']['Error']>,
    Sub<components['schemas']['Error'], output<typeof Z.Error>>,
  ];
  'schema ValidationFailedDetails': [
    Sub<output<typeof Z.ValidationFailedDetails>, components['schemas']['ValidationFailedDetails']>,
    Sub<components['schemas']['ValidationFailedDetails'], output<typeof Z.ValidationFailedDetails>>,
  ];
  'schema ErrorCode': [
    Sub<output<typeof Z.ErrorCode>, components['schemas']['ErrorCode']>,
    Sub<components['schemas']['ErrorCode'], output<typeof Z.ErrorCode>>,
  ];
  'schema PageInfo': [
    Sub<output<typeof Z.PageInfo>, components['schemas']['PageInfo']>,
    Sub<components['schemas']['PageInfo'], output<typeof Z.PageInfo>>,
  ];
  'schema Job': [
    Sub<output<typeof Z.Job>, components['schemas']['Job']>,
    Sub<components['schemas']['Job'], output<typeof Z.Job>>,
  ];
  'schema JobAccepted': [
    Sub<output<typeof Z.JobAccepted>, components['schemas']['JobAccepted']>,
    Sub<components['schemas']['JobAccepted'], output<typeof Z.JobAccepted>>,
  ];
  'schema Role': [
    Sub<output<typeof Z.Role>, components['schemas']['Role']>,
    Sub<components['schemas']['Role'], output<typeof Z.Role>>,
  ];
  'schema Platform': [
    Sub<output<typeof Z.Platform>, components['schemas']['Platform']>,
    Sub<components['schemas']['Platform'], output<typeof Z.Platform>>,
  ];
  'schema Me': [
    Sub<output<typeof Z.Me>, components['schemas']['Me']>,
    Sub<components['schemas']['Me'], output<typeof Z.Me>>,
  ];
  'schema Session': [
    Sub<output<typeof Z.Session>, components['schemas']['Session']>,
    Sub<components['schemas']['Session'], output<typeof Z.Session>>,
  ];
  'schema OtpStartRequest': [
    Sub<output<typeof Z.OtpStartRequest>, components['schemas']['OtpStartRequest']>,
    Sub<components['schemas']['OtpStartRequest'], output<typeof Z.OtpStartRequest>>,
  ];
  'schema OtpVerifyRequest': [
    Sub<output<typeof Z.OtpVerifyRequest>, components['schemas']['OtpVerifyRequest']>,
    Sub<components['schemas']['OtpVerifyRequest'], output<typeof Z.OtpVerifyRequest>>,
  ];
  'schema SessionCreated': [
    Sub<output<typeof Z.SessionCreated>, components['schemas']['SessionCreated']>,
    Sub<components['schemas']['SessionCreated'], output<typeof Z.SessionCreated>>,
  ];
  'schema Tenant': [
    Sub<output<typeof Z.Tenant>, components['schemas']['Tenant']>,
    Sub<components['schemas']['Tenant'], output<typeof Z.Tenant>>,
  ];
  'schema TenantUpdate': [
    Sub<output<typeof Z.TenantUpdate>, components['schemas']['TenantUpdate']>,
    Sub<components['schemas']['TenantUpdate'], output<typeof Z.TenantUpdate>>,
  ];
  'schema Entitlement': [
    Sub<output<typeof Z.Entitlement>, components['schemas']['Entitlement']>,
    Sub<components['schemas']['Entitlement'], output<typeof Z.Entitlement>>,
  ];
  'schema EntitlementSet': [
    Sub<output<typeof Z.EntitlementSet>, components['schemas']['EntitlementSet']>,
    Sub<components['schemas']['EntitlementSet'], output<typeof Z.EntitlementSet>>,
  ];
  'schema Meter': [
    Sub<output<typeof Z.Meter>, components['schemas']['Meter']>,
    Sub<components['schemas']['Meter'], output<typeof Z.Meter>>,
  ];
  'schema UsageMeter': [
    Sub<output<typeof Z.UsageMeter>, components['schemas']['UsageMeter']>,
    Sub<components['schemas']['UsageMeter'], output<typeof Z.UsageMeter>>,
  ];
  'schema UsageLedgerEntry': [
    Sub<output<typeof Z.UsageLedgerEntry>, components['schemas']['UsageLedgerEntry']>,
    Sub<components['schemas']['UsageLedgerEntry'], output<typeof Z.UsageLedgerEntry>>,
  ];
  'schema Workspace': [
    Sub<output<typeof Z.Workspace>, components['schemas']['Workspace']>,
    Sub<components['schemas']['Workspace'], output<typeof Z.Workspace>>,
  ];
  'schema WorkspaceCreate': [
    Sub<output<typeof Z.WorkspaceCreate>, components['schemas']['WorkspaceCreate']>,
    Sub<components['schemas']['WorkspaceCreate'], output<typeof Z.WorkspaceCreate>>,
  ];
  'schema WorkspaceUpdate': [
    Sub<output<typeof Z.WorkspaceUpdate>, components['schemas']['WorkspaceUpdate']>,
    Sub<components['schemas']['WorkspaceUpdate'], output<typeof Z.WorkspaceUpdate>>,
  ];
  'schema Membership': [
    Sub<output<typeof Z.Membership>, components['schemas']['Membership']>,
    Sub<components['schemas']['Membership'], output<typeof Z.Membership>>,
  ];
  'schema Invitation': [
    Sub<output<typeof Z.Invitation>, components['schemas']['Invitation']>,
    Sub<components['schemas']['Invitation'], output<typeof Z.Invitation>>,
  ];
  'schema InvitationCreate': [
    Sub<output<typeof Z.InvitationCreate>, components['schemas']['InvitationCreate']>,
    Sub<components['schemas']['InvitationCreate'], output<typeof Z.InvitationCreate>>,
  ];
  'schema Brand': [
    Sub<output<typeof Z.Brand>, components['schemas']['Brand']>,
    Sub<components['schemas']['Brand'], output<typeof Z.Brand>>,
  ];
  'schema BrandCreate': [
    Sub<output<typeof Z.BrandCreate>, components['schemas']['BrandCreate']>,
    Sub<components['schemas']['BrandCreate'], output<typeof Z.BrandCreate>>,
  ];
  'schema BrandUpdate': [
    Sub<output<typeof Z.BrandUpdate>, components['schemas']['BrandUpdate']>,
    Sub<components['schemas']['BrandUpdate'], output<typeof Z.BrandUpdate>>,
  ];
  'schema FieldProvenance': [
    Sub<output<typeof Z.FieldProvenance>, components['schemas']['FieldProvenance']>,
    Sub<components['schemas']['FieldProvenance'], output<typeof Z.FieldProvenance>>,
  ];
  'schema BrandProfileVersion': [
    Sub<output<typeof Z.BrandProfileVersion>, components['schemas']['BrandProfileVersion']>,
    Sub<components['schemas']['BrandProfileVersion'], output<typeof Z.BrandProfileVersion>>,
  ];
  'schema BrandProfileVersionCreate': [
    Sub<
      output<typeof Z.BrandProfileVersionCreate>,
      components['schemas']['BrandProfileVersionCreate']
    >,
    Sub<
      components['schemas']['BrandProfileVersionCreate'],
      output<typeof Z.BrandProfileVersionCreate>
    >,
  ];
  'schema BrandRuleKind': [
    Sub<output<typeof Z.BrandRuleKind>, components['schemas']['BrandRuleKind']>,
    Sub<components['schemas']['BrandRuleKind'], output<typeof Z.BrandRuleKind>>,
  ];
  'schema BrandRule': [
    Sub<output<typeof Z.BrandRule>, components['schemas']['BrandRule']>,
    Sub<components['schemas']['BrandRule'], output<typeof Z.BrandRule>>,
  ];
  'schema BrandRuleWrite': [
    Sub<output<typeof Z.BrandRuleWrite>, components['schemas']['BrandRuleWrite']>,
    Sub<components['schemas']['BrandRuleWrite'], output<typeof Z.BrandRuleWrite>>,
  ];
  'schema KnowledgeSource': [
    Sub<output<typeof Z.KnowledgeSource>, components['schemas']['KnowledgeSource']>,
    Sub<components['schemas']['KnowledgeSource'], output<typeof Z.KnowledgeSource>>,
  ];
  'schema KnowledgeSourceCreate': [
    Sub<output<typeof Z.KnowledgeSourceCreate>, components['schemas']['KnowledgeSourceCreate']>,
    Sub<components['schemas']['KnowledgeSourceCreate'], output<typeof Z.KnowledgeSourceCreate>>,
  ];
  'schema ConnectionStatus': [
    Sub<output<typeof Z.ConnectionStatus>, components['schemas']['ConnectionStatus']>,
    Sub<components['schemas']['ConnectionStatus'], output<typeof Z.ConnectionStatus>>,
  ];
  'schema SocialConnection': [
    Sub<output<typeof Z.SocialConnection>, components['schemas']['SocialConnection']>,
    Sub<components['schemas']['SocialConnection'], output<typeof Z.SocialConnection>>,
  ];
  'schema OAuthStartRequest': [
    Sub<output<typeof Z.OAuthStartRequest>, components['schemas']['OAuthStartRequest']>,
    Sub<components['schemas']['OAuthStartRequest'], output<typeof Z.OAuthStartRequest>>,
  ];
  'schema OAuthStartResponse': [
    Sub<output<typeof Z.OAuthStartResponse>, components['schemas']['OAuthStartResponse']>,
    Sub<components['schemas']['OAuthStartResponse'], output<typeof Z.OAuthStartResponse>>,
  ];
  'schema ConnectedAccount': [
    Sub<output<typeof Z.ConnectedAccount>, components['schemas']['ConnectedAccount']>,
    Sub<components['schemas']['ConnectedAccount'], output<typeof Z.ConnectedAccount>>,
  ];
  'schema CapabilityStatus': [
    Sub<output<typeof Z.CapabilityStatus>, components['schemas']['CapabilityStatus']>,
    Sub<components['schemas']['CapabilityStatus'], output<typeof Z.CapabilityStatus>>,
  ];
  'schema Capability': [
    Sub<output<typeof Z.Capability>, components['schemas']['Capability']>,
    Sub<components['schemas']['Capability'], output<typeof Z.Capability>>,
  ];
  'schema CapabilitySnapshot': [
    Sub<output<typeof Z.CapabilitySnapshot>, components['schemas']['CapabilitySnapshot']>,
    Sub<components['schemas']['CapabilitySnapshot'], output<typeof Z.CapabilitySnapshot>>,
  ];
  'schema WebhookSubscription': [
    Sub<output<typeof Z.WebhookSubscription>, components['schemas']['WebhookSubscription']>,
    Sub<components['schemas']['WebhookSubscription'], output<typeof Z.WebhookSubscription>>,
  ];
  'schema PolicyRule': [
    Sub<output<typeof Z.PolicyRule>, components['schemas']['PolicyRule']>,
    Sub<components['schemas']['PolicyRule'], output<typeof Z.PolicyRule>>,
  ];
  'schema PolicyRuleWrite': [
    Sub<output<typeof Z.PolicyRuleWrite>, components['schemas']['PolicyRuleWrite']>,
    Sub<components['schemas']['PolicyRuleWrite'], output<typeof Z.PolicyRuleWrite>>,
  ];
  'schema AutonomyMode': [
    Sub<output<typeof Z.AutonomyMode>, components['schemas']['AutonomyMode']>,
    Sub<components['schemas']['AutonomyMode'], output<typeof Z.AutonomyMode>>,
  ];
  'schema AutonomySettings': [
    Sub<output<typeof Z.AutonomySettings>, components['schemas']['AutonomySettings']>,
    Sub<components['schemas']['AutonomySettings'], output<typeof Z.AutonomySettings>>,
  ];
  'schema AutonomySettingsWrite': [
    Sub<output<typeof Z.AutonomySettingsWrite>, components['schemas']['AutonomySettingsWrite']>,
    Sub<components['schemas']['AutonomySettingsWrite'], output<typeof Z.AutonomySettingsWrite>>,
  ];
  'schema Pause': [
    Sub<output<typeof Z.Pause>, components['schemas']['Pause']>,
    Sub<components['schemas']['Pause'], output<typeof Z.Pause>>,
  ];
  'schema PauseCreate': [
    Sub<output<typeof Z.PauseCreate>, components['schemas']['PauseCreate']>,
    Sub<components['schemas']['PauseCreate'], output<typeof Z.PauseCreate>>,
  ];
  'schema Campaign': [
    Sub<output<typeof Z.Campaign>, components['schemas']['Campaign']>,
    Sub<components['schemas']['Campaign'], output<typeof Z.Campaign>>,
  ];
  'schema CampaignCreate': [
    Sub<output<typeof Z.CampaignCreate>, components['schemas']['CampaignCreate']>,
    Sub<components['schemas']['CampaignCreate'], output<typeof Z.CampaignCreate>>,
  ];
  'schema CampaignUpdate': [
    Sub<output<typeof Z.CampaignUpdate>, components['schemas']['CampaignUpdate']>,
    Sub<components['schemas']['CampaignUpdate'], output<typeof Z.CampaignUpdate>>,
  ];
  'schema ContentPillar': [
    Sub<output<typeof Z.ContentPillar>, components['schemas']['ContentPillar']>,
    Sub<components['schemas']['ContentPillar'], output<typeof Z.ContentPillar>>,
  ];
  'schema ContentPillarWrite': [
    Sub<output<typeof Z.ContentPillarWrite>, components['schemas']['ContentPillarWrite']>,
    Sub<components['schemas']['ContentPillarWrite'], output<typeof Z.ContentPillarWrite>>,
  ];
  'schema ContentStatus': [
    Sub<output<typeof Z.ContentStatus>, components['schemas']['ContentStatus']>,
    Sub<components['schemas']['ContentStatus'], output<typeof Z.ContentStatus>>,
  ];
  'schema ContentType': [
    Sub<output<typeof Z.ContentType>, components['schemas']['ContentType']>,
    Sub<components['schemas']['ContentType'], output<typeof Z.ContentType>>,
  ];
  'schema ContentItem': [
    Sub<output<typeof Z.ContentItem>, components['schemas']['ContentItem']>,
    Sub<components['schemas']['ContentItem'], output<typeof Z.ContentItem>>,
  ];
  'schema ContentItemCreate': [
    Sub<output<typeof Z.ContentItemCreate>, components['schemas']['ContentItemCreate']>,
    Sub<components['schemas']['ContentItemCreate'], output<typeof Z.ContentItemCreate>>,
  ];
  'schema ContentItemUpdate': [
    Sub<output<typeof Z.ContentItemUpdate>, components['schemas']['ContentItemUpdate']>,
    Sub<components['schemas']['ContentItemUpdate'], output<typeof Z.ContentItemUpdate>>,
  ];
  'schema MediaRef': [
    Sub<output<typeof Z.MediaRef>, components['schemas']['MediaRef']>,
    Sub<components['schemas']['MediaRef'], output<typeof Z.MediaRef>>,
  ];
  'schema ContentVersionCreate': [
    Sub<output<typeof Z.ContentVersionCreate>, components['schemas']['ContentVersionCreate']>,
    Sub<components['schemas']['ContentVersionCreate'], output<typeof Z.ContentVersionCreate>>,
  ];
  'schema ContentVersion': [
    Sub<output<typeof Z.ContentVersion>, components['schemas']['ContentVersion']>,
    Sub<components['schemas']['ContentVersion'], output<typeof Z.ContentVersion>>,
  ];
  'schema Provenance': [
    Sub<output<typeof Z.Provenance>, components['schemas']['Provenance']>,
    Sub<components['schemas']['Provenance'], output<typeof Z.Provenance>>,
  ];
  'schema AssetStatus': [
    Sub<output<typeof Z.AssetStatus>, components['schemas']['AssetStatus']>,
    Sub<components['schemas']['AssetStatus'], output<typeof Z.AssetStatus>>,
  ];
  'schema Asset': [
    Sub<output<typeof Z.Asset>, components['schemas']['Asset']>,
    Sub<components['schemas']['Asset'], output<typeof Z.Asset>>,
  ];
  'schema AssetUploadCreate': [
    Sub<output<typeof Z.AssetUploadCreate>, components['schemas']['AssetUploadCreate']>,
    Sub<components['schemas']['AssetUploadCreate'], output<typeof Z.AssetUploadCreate>>,
  ];
  'schema AssetUploadGrant': [
    Sub<output<typeof Z.AssetUploadGrant>, components['schemas']['AssetUploadGrant']>,
    Sub<components['schemas']['AssetUploadGrant'], output<typeof Z.AssetUploadGrant>>,
  ];
  'schema AssetUpdate': [
    Sub<output<typeof Z.AssetUpdate>, components['schemas']['AssetUpdate']>,
    Sub<components['schemas']['AssetUpdate'], output<typeof Z.AssetUpdate>>,
  ];
  'schema ApprovalStatus': [
    Sub<output<typeof Z.ApprovalStatus>, components['schemas']['ApprovalStatus']>,
    Sub<components['schemas']['ApprovalStatus'], output<typeof Z.ApprovalStatus>>,
  ];
  'schema ApprovalRequest': [
    Sub<output<typeof Z.ApprovalRequest>, components['schemas']['ApprovalRequest']>,
    Sub<components['schemas']['ApprovalRequest'], output<typeof Z.ApprovalRequest>>,
  ];
  'schema ApprovalRequestCreate': [
    Sub<output<typeof Z.ApprovalRequestCreate>, components['schemas']['ApprovalRequestCreate']>,
    Sub<components['schemas']['ApprovalRequestCreate'], output<typeof Z.ApprovalRequestCreate>>,
  ];
  'schema ApprovalDecision': [
    Sub<output<typeof Z.ApprovalDecision>, components['schemas']['ApprovalDecision']>,
    Sub<components['schemas']['ApprovalDecision'], output<typeof Z.ApprovalDecision>>,
  ];
  'schema ApprovalEvent': [
    Sub<output<typeof Z.ApprovalEvent>, components['schemas']['ApprovalEvent']>,
    Sub<components['schemas']['ApprovalEvent'], output<typeof Z.ApprovalEvent>>,
  ];
  'schema ExternalApprovalLinkCreate': [
    Sub<
      output<typeof Z.ExternalApprovalLinkCreate>,
      components['schemas']['ExternalApprovalLinkCreate']
    >,
    Sub<
      components['schemas']['ExternalApprovalLinkCreate'],
      output<typeof Z.ExternalApprovalLinkCreate>
    >,
  ];
  'schema ExternalApprovalLink': [
    Sub<output<typeof Z.ExternalApprovalLink>, components['schemas']['ExternalApprovalLink']>,
    Sub<components['schemas']['ExternalApprovalLink'], output<typeof Z.ExternalApprovalLink>>,
  ];
  'schema ExternalApprovalLinkIssued': [
    Sub<
      output<typeof Z.ExternalApprovalLinkIssued>,
      components['schemas']['ExternalApprovalLinkIssued']
    >,
    Sub<
      components['schemas']['ExternalApprovalLinkIssued'],
      output<typeof Z.ExternalApprovalLinkIssued>
    >,
  ];
  'schema ExternalApproval': [
    Sub<output<typeof Z.ExternalApproval>, components['schemas']['ExternalApproval']>,
    Sub<components['schemas']['ExternalApproval'], output<typeof Z.ExternalApproval>>,
  ];
  'schema ExternalDecision': [
    Sub<output<typeof Z.ExternalDecision>, components['schemas']['ExternalDecision']>,
    Sub<components['schemas']['ExternalDecision'], output<typeof Z.ExternalDecision>>,
  ];
  'schema ExternalDecisionResult': [
    Sub<output<typeof Z.ExternalDecisionResult>, components['schemas']['ExternalDecisionResult']>,
    Sub<components['schemas']['ExternalDecisionResult'], output<typeof Z.ExternalDecisionResult>>,
  ];
  'schema PublishFormat': [
    Sub<output<typeof Z.PublishFormat>, components['schemas']['PublishFormat']>,
    Sub<components['schemas']['PublishFormat'], output<typeof Z.PublishFormat>>,
  ];
  'schema PublishTargetRequest': [
    Sub<output<typeof Z.PublishTargetRequest>, components['schemas']['PublishTargetRequest']>,
    Sub<components['schemas']['PublishTargetRequest'], output<typeof Z.PublishTargetRequest>>,
  ];
  'schema PublishRequestCreate': [
    Sub<output<typeof Z.PublishRequestCreate>, components['schemas']['PublishRequestCreate']>,
    Sub<components['schemas']['PublishRequestCreate'], output<typeof Z.PublishRequestCreate>>,
  ];
  'schema PublishRequestAccepted': [
    Sub<output<typeof Z.PublishRequestAccepted>, components['schemas']['PublishRequestAccepted']>,
    Sub<components['schemas']['PublishRequestAccepted'], output<typeof Z.PublishRequestAccepted>>,
  ];
  'schema PublishJobState': [
    Sub<output<typeof Z.PublishJobState>, components['schemas']['PublishJobState']>,
    Sub<components['schemas']['PublishJobState'], output<typeof Z.PublishJobState>>,
  ];
  'schema PublishJob': [
    Sub<output<typeof Z.PublishJob>, components['schemas']['PublishJob']>,
    Sub<components['schemas']['PublishJob'], output<typeof Z.PublishJob>>,
  ];
  'schema PublishAttempt': [
    Sub<output<typeof Z.PublishAttempt>, components['schemas']['PublishAttempt']>,
    Sub<components['schemas']['PublishAttempt'], output<typeof Z.PublishAttempt>>,
  ];
  'schema UnknownOutcomeResolution': [
    Sub<
      output<typeof Z.UnknownOutcomeResolution>,
      components['schemas']['UnknownOutcomeResolution']
    >,
    Sub<
      components['schemas']['UnknownOutcomeResolution'],
      output<typeof Z.UnknownOutcomeResolution>
    >,
  ];
  'schema PlatformPost': [
    Sub<output<typeof Z.PlatformPost>, components['schemas']['PlatformPost']>,
    Sub<components['schemas']['PlatformPost'], output<typeof Z.PlatformPost>>,
  ];
  'schema PostMetricsRow': [
    Sub<output<typeof Z.PostMetricsRow>, components['schemas']['PostMetricsRow']>,
    Sub<components['schemas']['PostMetricsRow'], output<typeof Z.PostMetricsRow>>,
  ];
  'schema AssistedTaskState': [
    Sub<output<typeof Z.AssistedTaskState>, components['schemas']['AssistedTaskState']>,
    Sub<components['schemas']['AssistedTaskState'], output<typeof Z.AssistedTaskState>>,
  ];
  'schema AssistedTask': [
    Sub<output<typeof Z.AssistedTask>, components['schemas']['AssistedTask']>,
    Sub<components['schemas']['AssistedTask'], output<typeof Z.AssistedTask>>,
  ];
  'schema PublishKit': [
    Sub<output<typeof Z.PublishKit>, components['schemas']['PublishKit']>,
    Sub<components['schemas']['PublishKit'], output<typeof Z.PublishKit>>,
  ];
  'schema AssistedTaskComplete': [
    Sub<output<typeof Z.AssistedTaskComplete>, components['schemas']['AssistedTaskComplete']>,
    Sub<components['schemas']['AssistedTaskComplete'], output<typeof Z.AssistedTaskComplete>>,
  ];
  'schema CalendarEntry': [
    Sub<output<typeof Z.CalendarEntry>, components['schemas']['CalendarEntry']>,
    Sub<components['schemas']['CalendarEntry'], output<typeof Z.CalendarEntry>>,
  ];
  'schema AuditEvent': [
    Sub<output<typeof Z.AuditEvent>, components['schemas']['AuditEvent']>,
    Sub<components['schemas']['AuditEvent'], output<typeof Z.AuditEvent>>,
  ];
  'schema AuditEventDetail': [
    Sub<output<typeof Z.AuditEventDetail>, components['schemas']['AuditEventDetail']>,
    Sub<components['schemas']['AuditEventDetail'], output<typeof Z.AuditEventDetail>>,
  ];
  'schema DataRequestCreate': [
    Sub<output<typeof Z.DataRequestCreate>, components['schemas']['DataRequestCreate']>,
    Sub<components['schemas']['DataRequestCreate'], output<typeof Z.DataRequestCreate>>,
  ];
  'schema DataRequest': [
    Sub<output<typeof Z.DataRequest>, components['schemas']['DataRequest']>,
    Sub<components['schemas']['DataRequest'], output<typeof Z.DataRequest>>,
  ];
  'getHealth response 200': [
    Sub<output<typeof Z.GetHealthResponse>, JsonBody<operations['getHealth']['responses'][200]>>,
    Sub<JsonBody<operations['getHealth']['responses'][200]>, output<typeof Z.GetHealthResponse>>,
  ];
  'startOtp body': [
    Sub<output<typeof Z.StartOtpBody>, JsonBody<operations['startOtp']['requestBody']>>,
    Sub<JsonBody<operations['startOtp']['requestBody']>, output<typeof Z.StartOtpBody>>,
  ];
  'verifyOtp body': [
    Sub<output<typeof Z.VerifyOtpBody>, JsonBody<operations['verifyOtp']['requestBody']>>,
    Sub<JsonBody<operations['verifyOtp']['requestBody']>, output<typeof Z.VerifyOtpBody>>,
  ];
  'verifyOtp response 200': [
    Sub<output<typeof Z.VerifyOtpResponse>, JsonBody<operations['verifyOtp']['responses'][200]>>,
    Sub<JsonBody<operations['verifyOtp']['responses'][200]>, output<typeof Z.VerifyOtpResponse>>,
  ];
  'getSession response 200': [
    Sub<output<typeof Z.GetSessionResponse>, JsonBody<operations['getSession']['responses'][200]>>,
    Sub<JsonBody<operations['getSession']['responses'][200]>, output<typeof Z.GetSessionResponse>>,
  ];
  'signOut header': [
    Sub<output<typeof Z.SignOutHeader>, NonNullable<operations['signOut']['parameters']['header']>>,
    Sub<NonNullable<operations['signOut']['parameters']['header']>, output<typeof Z.SignOutHeader>>,
  ];
  'listSessions query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListSessionsQueryParams>, 'limit'>,
      NonNullable<operations['listSessions']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listSessions']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListSessionsQueryParams>, 'limit'>
    >,
  ];
  'listSessions response 200': [
    Sub<
      output<typeof Z.ListSessionsResponse>,
      JsonBody<operations['listSessions']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listSessions']['responses'][200]>,
      output<typeof Z.ListSessionsResponse>
    >,
  ];
  'revokeSession path': [
    Sub<
      output<typeof Z.RevokeSessionParams>,
      NonNullable<operations['revokeSession']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['revokeSession']['parameters']['path']>,
      output<typeof Z.RevokeSessionParams>
    >,
  ];
  'revokeSession header': [
    Sub<
      output<typeof Z.RevokeSessionHeader>,
      NonNullable<operations['revokeSession']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['revokeSession']['parameters']['header']>,
      output<typeof Z.RevokeSessionHeader>
    >,
  ];
  'getMe response 200': [
    Sub<output<typeof Z.GetMeResponse>, JsonBody<operations['getMe']['responses'][200]>>,
    Sub<JsonBody<operations['getMe']['responses'][200]>, output<typeof Z.GetMeResponse>>,
  ];
  'listMemberships query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListMembershipsQueryParams>, 'limit'>,
      NonNullable<operations['listMemberships']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listMemberships']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListMembershipsQueryParams>, 'limit'>
    >,
  ];
  'listMemberships response 200': [
    Sub<
      output<typeof Z.ListMembershipsResponse>,
      JsonBody<operations['listMemberships']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listMemberships']['responses'][200]>,
      output<typeof Z.ListMembershipsResponse>
    >,
  ];
  'getTenant response 200': [
    Sub<output<typeof Z.GetTenantResponse>, JsonBody<operations['getTenant']['responses'][200]>>,
    Sub<JsonBody<operations['getTenant']['responses'][200]>, output<typeof Z.GetTenantResponse>>,
  ];
  'updateTenant header': [
    Sub<
      output<typeof Z.UpdateTenantHeader>,
      NonNullable<operations['updateTenant']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateTenant']['parameters']['header']>,
      output<typeof Z.UpdateTenantHeader>
    >,
  ];
  'updateTenant body': [
    Sub<output<typeof Z.UpdateTenantBody>, JsonBody<operations['updateTenant']['requestBody']>>,
    Sub<JsonBody<operations['updateTenant']['requestBody']>, output<typeof Z.UpdateTenantBody>>,
  ];
  'updateTenant response 200': [
    Sub<
      output<typeof Z.UpdateTenantResponse>,
      JsonBody<operations['updateTenant']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateTenant']['responses'][200]>,
      output<typeof Z.UpdateTenantResponse>
    >,
  ];
  'getEntitlements response 200': [
    Sub<
      output<typeof Z.GetEntitlementsResponse>,
      JsonBody<operations['getEntitlements']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getEntitlements']['responses'][200]>,
      output<typeof Z.GetEntitlementsResponse>
    >,
  ];
  'getUsage query': [
    Sub<
      output<typeof Z.GetUsageQueryParams>,
      NonNullable<operations['getUsage']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['getUsage']['parameters']['query']>,
      output<typeof Z.GetUsageQueryParams>
    >,
  ];
  'getUsage response 200': [
    Sub<output<typeof Z.GetUsageResponse>, JsonBody<operations['getUsage']['responses'][200]>>,
    Sub<JsonBody<operations['getUsage']['responses'][200]>, output<typeof Z.GetUsageResponse>>,
  ];
  'listUsageLedger query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListUsageLedgerQueryParams>, 'limit'>,
      NonNullable<operations['listUsageLedger']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listUsageLedger']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListUsageLedgerQueryParams>, 'limit'>
    >,
  ];
  'listUsageLedger response 200': [
    Sub<
      output<typeof Z.ListUsageLedgerResponse>,
      JsonBody<operations['listUsageLedger']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listUsageLedger']['responses'][200]>,
      output<typeof Z.ListUsageLedgerResponse>
    >,
  ];
  'listWorkspaces query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListWorkspacesQueryParams>, 'limit'>,
      NonNullable<operations['listWorkspaces']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listWorkspaces']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListWorkspacesQueryParams>, 'limit'>
    >,
  ];
  'listWorkspaces response 200': [
    Sub<
      output<typeof Z.ListWorkspacesResponse>,
      JsonBody<operations['listWorkspaces']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listWorkspaces']['responses'][200]>,
      output<typeof Z.ListWorkspacesResponse>
    >,
  ];
  'createWorkspace header': [
    Sub<
      output<typeof Z.CreateWorkspaceHeader>,
      NonNullable<operations['createWorkspace']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createWorkspace']['parameters']['header']>,
      output<typeof Z.CreateWorkspaceHeader>
    >,
  ];
  'createWorkspace body': [
    Sub<
      output<typeof Z.CreateWorkspaceBody>,
      JsonBody<operations['createWorkspace']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createWorkspace']['requestBody']>,
      output<typeof Z.CreateWorkspaceBody>
    >,
  ];
  'createWorkspace response 201': [
    Sub<
      output<typeof Z.CreateWorkspaceResponse>,
      JsonBody<operations['createWorkspace']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createWorkspace']['responses'][201]>,
      output<typeof Z.CreateWorkspaceResponse>
    >,
  ];
  'getWorkspace path': [
    Sub<
      output<typeof Z.GetWorkspaceParams>,
      NonNullable<operations['getWorkspace']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getWorkspace']['parameters']['path']>,
      output<typeof Z.GetWorkspaceParams>
    >,
  ];
  'getWorkspace response 200': [
    Sub<
      output<typeof Z.GetWorkspaceResponse>,
      JsonBody<operations['getWorkspace']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getWorkspace']['responses'][200]>,
      output<typeof Z.GetWorkspaceResponse>
    >,
  ];
  'updateWorkspace path': [
    Sub<
      output<typeof Z.UpdateWorkspaceParams>,
      NonNullable<operations['updateWorkspace']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['updateWorkspace']['parameters']['path']>,
      output<typeof Z.UpdateWorkspaceParams>
    >,
  ];
  'updateWorkspace header': [
    Sub<
      output<typeof Z.UpdateWorkspaceHeader>,
      NonNullable<operations['updateWorkspace']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateWorkspace']['parameters']['header']>,
      output<typeof Z.UpdateWorkspaceHeader>
    >,
  ];
  'updateWorkspace body': [
    Sub<
      output<typeof Z.UpdateWorkspaceBody>,
      JsonBody<operations['updateWorkspace']['requestBody']>
    >,
    Sub<
      JsonBody<operations['updateWorkspace']['requestBody']>,
      output<typeof Z.UpdateWorkspaceBody>
    >,
  ];
  'updateWorkspace response 200': [
    Sub<
      output<typeof Z.UpdateWorkspaceResponse>,
      JsonBody<operations['updateWorkspace']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateWorkspace']['responses'][200]>,
      output<typeof Z.UpdateWorkspaceResponse>
    >,
  ];
  'listMembers path': [
    Sub<
      output<typeof Z.ListMembersParams>,
      NonNullable<operations['listMembers']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listMembers']['parameters']['path']>,
      output<typeof Z.ListMembersParams>
    >,
  ];
  'listMembers query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListMembersQueryParams>, 'limit'>,
      NonNullable<operations['listMembers']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listMembers']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListMembersQueryParams>, 'limit'>
    >,
  ];
  'listMembers response 200': [
    Sub<
      output<typeof Z.ListMembersResponse>,
      JsonBody<operations['listMembers']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listMembers']['responses'][200]>,
      output<typeof Z.ListMembersResponse>
    >,
  ];
  'removeMember path': [
    Sub<
      output<typeof Z.RemoveMemberParams>,
      NonNullable<operations['removeMember']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['removeMember']['parameters']['path']>,
      output<typeof Z.RemoveMemberParams>
    >,
  ];
  'removeMember header': [
    Sub<
      output<typeof Z.RemoveMemberHeader>,
      NonNullable<operations['removeMember']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['removeMember']['parameters']['header']>,
      output<typeof Z.RemoveMemberHeader>
    >,
  ];
  'changeMemberRole path': [
    Sub<
      output<typeof Z.ChangeMemberRoleParams>,
      NonNullable<operations['changeMemberRole']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['changeMemberRole']['parameters']['path']>,
      output<typeof Z.ChangeMemberRoleParams>
    >,
  ];
  'changeMemberRole header': [
    Sub<
      output<typeof Z.ChangeMemberRoleHeader>,
      NonNullable<operations['changeMemberRole']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['changeMemberRole']['parameters']['header']>,
      output<typeof Z.ChangeMemberRoleHeader>
    >,
  ];
  'changeMemberRole body': [
    Sub<
      output<typeof Z.ChangeMemberRoleBody>,
      JsonBody<operations['changeMemberRole']['requestBody']>
    >,
    Sub<
      JsonBody<operations['changeMemberRole']['requestBody']>,
      output<typeof Z.ChangeMemberRoleBody>
    >,
  ];
  'changeMemberRole response 200': [
    Sub<
      output<typeof Z.ChangeMemberRoleResponse>,
      JsonBody<operations['changeMemberRole']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['changeMemberRole']['responses'][200]>,
      output<typeof Z.ChangeMemberRoleResponse>
    >,
  ];
  'listInvitations path': [
    Sub<
      output<typeof Z.ListInvitationsParams>,
      NonNullable<operations['listInvitations']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listInvitations']['parameters']['path']>,
      output<typeof Z.ListInvitationsParams>
    >,
  ];
  'listInvitations query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListInvitationsQueryParams>, 'limit'>,
      NonNullable<operations['listInvitations']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listInvitations']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListInvitationsQueryParams>, 'limit'>
    >,
  ];
  'listInvitations response 200': [
    Sub<
      output<typeof Z.ListInvitationsResponse>,
      JsonBody<operations['listInvitations']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listInvitations']['responses'][200]>,
      output<typeof Z.ListInvitationsResponse>
    >,
  ];
  'createInvitation path': [
    Sub<
      output<typeof Z.CreateInvitationParams>,
      NonNullable<operations['createInvitation']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createInvitation']['parameters']['path']>,
      output<typeof Z.CreateInvitationParams>
    >,
  ];
  'createInvitation header': [
    Sub<
      output<typeof Z.CreateInvitationHeader>,
      NonNullable<operations['createInvitation']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createInvitation']['parameters']['header']>,
      output<typeof Z.CreateInvitationHeader>
    >,
  ];
  'createInvitation body': [
    Sub<
      output<typeof Z.CreateInvitationBody>,
      JsonBody<operations['createInvitation']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createInvitation']['requestBody']>,
      output<typeof Z.CreateInvitationBody>
    >,
  ];
  'createInvitation response 201': [
    Sub<
      output<typeof Z.CreateInvitationResponse>,
      JsonBody<operations['createInvitation']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createInvitation']['responses'][201]>,
      output<typeof Z.CreateInvitationResponse>
    >,
  ];
  'revokeInvitation path': [
    Sub<
      output<typeof Z.RevokeInvitationParams>,
      NonNullable<operations['revokeInvitation']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['revokeInvitation']['parameters']['path']>,
      output<typeof Z.RevokeInvitationParams>
    >,
  ];
  'revokeInvitation header': [
    Sub<
      output<typeof Z.RevokeInvitationHeader>,
      NonNullable<operations['revokeInvitation']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['revokeInvitation']['parameters']['header']>,
      output<typeof Z.RevokeInvitationHeader>
    >,
  ];
  'acceptInvitation header': [
    Sub<
      output<typeof Z.AcceptInvitationHeader>,
      NonNullable<operations['acceptInvitation']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['acceptInvitation']['parameters']['header']>,
      output<typeof Z.AcceptInvitationHeader>
    >,
  ];
  'acceptInvitation body': [
    Sub<
      output<typeof Z.AcceptInvitationBody>,
      JsonBody<operations['acceptInvitation']['requestBody']>
    >,
    Sub<
      JsonBody<operations['acceptInvitation']['requestBody']>,
      output<typeof Z.AcceptInvitationBody>
    >,
  ];
  'acceptInvitation response 200': [
    Sub<
      output<typeof Z.AcceptInvitationResponse>,
      JsonBody<operations['acceptInvitation']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['acceptInvitation']['responses'][200]>,
      output<typeof Z.AcceptInvitationResponse>
    >,
  ];
  'listBrands path': [
    Sub<
      output<typeof Z.ListBrandsParams>,
      NonNullable<operations['listBrands']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listBrands']['parameters']['path']>,
      output<typeof Z.ListBrandsParams>
    >,
  ];
  'listBrands query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListBrandsQueryParams>, 'limit'>,
      NonNullable<operations['listBrands']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listBrands']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListBrandsQueryParams>, 'limit'>
    >,
  ];
  'listBrands response 200': [
    Sub<output<typeof Z.ListBrandsResponse>, JsonBody<operations['listBrands']['responses'][200]>>,
    Sub<JsonBody<operations['listBrands']['responses'][200]>, output<typeof Z.ListBrandsResponse>>,
  ];
  'createBrand path': [
    Sub<
      output<typeof Z.CreateBrandParams>,
      NonNullable<operations['createBrand']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createBrand']['parameters']['path']>,
      output<typeof Z.CreateBrandParams>
    >,
  ];
  'createBrand header': [
    Sub<
      output<typeof Z.CreateBrandHeader>,
      NonNullable<operations['createBrand']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createBrand']['parameters']['header']>,
      output<typeof Z.CreateBrandHeader>
    >,
  ];
  'createBrand body': [
    Sub<output<typeof Z.CreateBrandBody>, JsonBody<operations['createBrand']['requestBody']>>,
    Sub<JsonBody<operations['createBrand']['requestBody']>, output<typeof Z.CreateBrandBody>>,
  ];
  'createBrand response 201': [
    Sub<
      output<typeof Z.CreateBrandResponse>,
      JsonBody<operations['createBrand']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createBrand']['responses'][201]>,
      output<typeof Z.CreateBrandResponse>
    >,
  ];
  'getBrand path': [
    Sub<output<typeof Z.GetBrandParams>, NonNullable<operations['getBrand']['parameters']['path']>>,
    Sub<NonNullable<operations['getBrand']['parameters']['path']>, output<typeof Z.GetBrandParams>>,
  ];
  'getBrand response 200': [
    Sub<output<typeof Z.GetBrandResponse>, JsonBody<operations['getBrand']['responses'][200]>>,
    Sub<JsonBody<operations['getBrand']['responses'][200]>, output<typeof Z.GetBrandResponse>>,
  ];
  'updateBrand path': [
    Sub<
      output<typeof Z.UpdateBrandParams>,
      NonNullable<operations['updateBrand']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['updateBrand']['parameters']['path']>,
      output<typeof Z.UpdateBrandParams>
    >,
  ];
  'updateBrand header': [
    Sub<
      output<typeof Z.UpdateBrandHeader>,
      NonNullable<operations['updateBrand']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateBrand']['parameters']['header']>,
      output<typeof Z.UpdateBrandHeader>
    >,
  ];
  'updateBrand body': [
    Sub<output<typeof Z.UpdateBrandBody>, JsonBody<operations['updateBrand']['requestBody']>>,
    Sub<JsonBody<operations['updateBrand']['requestBody']>, output<typeof Z.UpdateBrandBody>>,
  ];
  'updateBrand response 200': [
    Sub<
      output<typeof Z.UpdateBrandResponse>,
      JsonBody<operations['updateBrand']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateBrand']['responses'][200]>,
      output<typeof Z.UpdateBrandResponse>
    >,
  ];
  'getCurrentBrandProfile path': [
    Sub<
      output<typeof Z.GetCurrentBrandProfileParams>,
      NonNullable<operations['getCurrentBrandProfile']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getCurrentBrandProfile']['parameters']['path']>,
      output<typeof Z.GetCurrentBrandProfileParams>
    >,
  ];
  'getCurrentBrandProfile response 200': [
    Sub<
      output<typeof Z.GetCurrentBrandProfileResponse>,
      JsonBody<operations['getCurrentBrandProfile']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getCurrentBrandProfile']['responses'][200]>,
      output<typeof Z.GetCurrentBrandProfileResponse>
    >,
  ];
  'listBrandProfileVersions path': [
    Sub<
      output<typeof Z.ListBrandProfileVersionsParams>,
      NonNullable<operations['listBrandProfileVersions']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listBrandProfileVersions']['parameters']['path']>,
      output<typeof Z.ListBrandProfileVersionsParams>
    >,
  ];
  'listBrandProfileVersions query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListBrandProfileVersionsQueryParams>, 'limit'>,
      NonNullable<operations['listBrandProfileVersions']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listBrandProfileVersions']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListBrandProfileVersionsQueryParams>, 'limit'>
    >,
  ];
  'listBrandProfileVersions response 200': [
    Sub<
      output<typeof Z.ListBrandProfileVersionsResponse>,
      JsonBody<operations['listBrandProfileVersions']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listBrandProfileVersions']['responses'][200]>,
      output<typeof Z.ListBrandProfileVersionsResponse>
    >,
  ];
  'createBrandProfileVersion path': [
    Sub<
      output<typeof Z.CreateBrandProfileVersionParams>,
      NonNullable<operations['createBrandProfileVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createBrandProfileVersion']['parameters']['path']>,
      output<typeof Z.CreateBrandProfileVersionParams>
    >,
  ];
  'createBrandProfileVersion header': [
    Sub<
      output<typeof Z.CreateBrandProfileVersionHeader>,
      NonNullable<operations['createBrandProfileVersion']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createBrandProfileVersion']['parameters']['header']>,
      output<typeof Z.CreateBrandProfileVersionHeader>
    >,
  ];
  'createBrandProfileVersion body': [
    Sub<
      output<typeof Z.CreateBrandProfileVersionBody>,
      JsonBody<operations['createBrandProfileVersion']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createBrandProfileVersion']['requestBody']>,
      output<typeof Z.CreateBrandProfileVersionBody>
    >,
  ];
  'createBrandProfileVersion response 201': [
    Sub<
      output<typeof Z.CreateBrandProfileVersionResponse>,
      JsonBody<operations['createBrandProfileVersion']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createBrandProfileVersion']['responses'][201]>,
      output<typeof Z.CreateBrandProfileVersionResponse>
    >,
  ];
  'getBrandProfileVersion path': [
    Sub<
      output<typeof Z.GetBrandProfileVersionParams>,
      NonNullable<operations['getBrandProfileVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getBrandProfileVersion']['parameters']['path']>,
      output<typeof Z.GetBrandProfileVersionParams>
    >,
  ];
  'getBrandProfileVersion response 200': [
    Sub<
      output<typeof Z.GetBrandProfileVersionResponse>,
      JsonBody<operations['getBrandProfileVersion']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getBrandProfileVersion']['responses'][200]>,
      output<typeof Z.GetBrandProfileVersionResponse>
    >,
  ];
  'restoreBrandProfileVersion path': [
    Sub<
      output<typeof Z.RestoreBrandProfileVersionParams>,
      NonNullable<operations['restoreBrandProfileVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['restoreBrandProfileVersion']['parameters']['path']>,
      output<typeof Z.RestoreBrandProfileVersionParams>
    >,
  ];
  'restoreBrandProfileVersion header': [
    Sub<
      output<typeof Z.RestoreBrandProfileVersionHeader>,
      NonNullable<operations['restoreBrandProfileVersion']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['restoreBrandProfileVersion']['parameters']['header']>,
      output<typeof Z.RestoreBrandProfileVersionHeader>
    >,
  ];
  'restoreBrandProfileVersion response 201': [
    Sub<
      output<typeof Z.RestoreBrandProfileVersionResponse>,
      JsonBody<operations['restoreBrandProfileVersion']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['restoreBrandProfileVersion']['responses'][201]>,
      output<typeof Z.RestoreBrandProfileVersionResponse>
    >,
  ];
  'listBrandRules path': [
    Sub<
      output<typeof Z.ListBrandRulesParams>,
      NonNullable<operations['listBrandRules']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listBrandRules']['parameters']['path']>,
      output<typeof Z.ListBrandRulesParams>
    >,
  ];
  'listBrandRules query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListBrandRulesQueryParams>, 'limit'>,
      NonNullable<operations['listBrandRules']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listBrandRules']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListBrandRulesQueryParams>, 'limit'>
    >,
  ];
  'listBrandRules response 200': [
    Sub<
      output<typeof Z.ListBrandRulesResponse>,
      JsonBody<operations['listBrandRules']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listBrandRules']['responses'][200]>,
      output<typeof Z.ListBrandRulesResponse>
    >,
  ];
  'putBrandRule path': [
    Sub<
      output<typeof Z.PutBrandRuleParams>,
      NonNullable<operations['putBrandRule']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['putBrandRule']['parameters']['path']>,
      output<typeof Z.PutBrandRuleParams>
    >,
  ];
  'putBrandRule header': [
    Sub<
      output<typeof Z.PutBrandRuleHeader>,
      NonNullable<operations['putBrandRule']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['putBrandRule']['parameters']['header']>,
      output<typeof Z.PutBrandRuleHeader>
    >,
  ];
  'putBrandRule body': [
    Sub<output<typeof Z.PutBrandRuleBody>, JsonBody<operations['putBrandRule']['requestBody']>>,
    Sub<JsonBody<operations['putBrandRule']['requestBody']>, output<typeof Z.PutBrandRuleBody>>,
  ];
  'putBrandRule response 200': [
    Sub<
      output<typeof Z.PutBrandRuleResponse>,
      JsonBody<operations['putBrandRule']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['putBrandRule']['responses'][200]>,
      output<typeof Z.PutBrandRuleResponse>
    >,
  ];
  'listBrandRuleVersions path': [
    Sub<
      output<typeof Z.ListBrandRuleVersionsParams>,
      NonNullable<operations['listBrandRuleVersions']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listBrandRuleVersions']['parameters']['path']>,
      output<typeof Z.ListBrandRuleVersionsParams>
    >,
  ];
  'listBrandRuleVersions query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListBrandRuleVersionsQueryParams>, 'limit'>,
      NonNullable<operations['listBrandRuleVersions']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listBrandRuleVersions']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListBrandRuleVersionsQueryParams>, 'limit'>
    >,
  ];
  'listBrandRuleVersions response 200': [
    Sub<
      output<typeof Z.ListBrandRuleVersionsResponse>,
      JsonBody<operations['listBrandRuleVersions']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listBrandRuleVersions']['responses'][200]>,
      output<typeof Z.ListBrandRuleVersionsResponse>
    >,
  ];
  'listKnowledgeSources path': [
    Sub<
      output<typeof Z.ListKnowledgeSourcesParams>,
      NonNullable<operations['listKnowledgeSources']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listKnowledgeSources']['parameters']['path']>,
      output<typeof Z.ListKnowledgeSourcesParams>
    >,
  ];
  'listKnowledgeSources query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListKnowledgeSourcesQueryParams>, 'limit'>,
      NonNullable<operations['listKnowledgeSources']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listKnowledgeSources']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListKnowledgeSourcesQueryParams>, 'limit'>
    >,
  ];
  'listKnowledgeSources response 200': [
    Sub<
      output<typeof Z.ListKnowledgeSourcesResponse>,
      JsonBody<operations['listKnowledgeSources']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listKnowledgeSources']['responses'][200]>,
      output<typeof Z.ListKnowledgeSourcesResponse>
    >,
  ];
  'createKnowledgeSource path': [
    Sub<
      output<typeof Z.CreateKnowledgeSourceParams>,
      NonNullable<operations['createKnowledgeSource']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createKnowledgeSource']['parameters']['path']>,
      output<typeof Z.CreateKnowledgeSourceParams>
    >,
  ];
  'createKnowledgeSource header': [
    Sub<
      output<typeof Z.CreateKnowledgeSourceHeader>,
      NonNullable<operations['createKnowledgeSource']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createKnowledgeSource']['parameters']['header']>,
      output<typeof Z.CreateKnowledgeSourceHeader>
    >,
  ];
  'createKnowledgeSource body': [
    Sub<
      output<typeof Z.CreateKnowledgeSourceBody>,
      JsonBody<operations['createKnowledgeSource']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createKnowledgeSource']['requestBody']>,
      output<typeof Z.CreateKnowledgeSourceBody>
    >,
  ];
  'createKnowledgeSource response 202': [
    Sub<
      output<typeof Z.CreateKnowledgeSourceResponse>,
      JsonBody<operations['createKnowledgeSource']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['createKnowledgeSource']['responses'][202]>,
      output<typeof Z.CreateKnowledgeSourceResponse>
    >,
  ];
  'getKnowledgeSource path': [
    Sub<
      output<typeof Z.GetKnowledgeSourceParams>,
      NonNullable<operations['getKnowledgeSource']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getKnowledgeSource']['parameters']['path']>,
      output<typeof Z.GetKnowledgeSourceParams>
    >,
  ];
  'getKnowledgeSource response 200': [
    Sub<
      output<typeof Z.GetKnowledgeSourceResponse>,
      JsonBody<operations['getKnowledgeSource']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getKnowledgeSource']['responses'][200]>,
      output<typeof Z.GetKnowledgeSourceResponse>
    >,
  ];
  'deleteKnowledgeSource path': [
    Sub<
      output<typeof Z.DeleteKnowledgeSourceParams>,
      NonNullable<operations['deleteKnowledgeSource']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['deleteKnowledgeSource']['parameters']['path']>,
      output<typeof Z.DeleteKnowledgeSourceParams>
    >,
  ];
  'deleteKnowledgeSource query': [
    Sub<
      output<typeof Z.DeleteKnowledgeSourceQueryParams>,
      NonNullable<operations['deleteKnowledgeSource']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['deleteKnowledgeSource']['parameters']['query']>,
      output<typeof Z.DeleteKnowledgeSourceQueryParams>
    >,
  ];
  'deleteKnowledgeSource header': [
    Sub<
      output<typeof Z.DeleteKnowledgeSourceHeader>,
      NonNullable<operations['deleteKnowledgeSource']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['deleteKnowledgeSource']['parameters']['header']>,
      output<typeof Z.DeleteKnowledgeSourceHeader>
    >,
  ];
  'deleteKnowledgeSource response 202': [
    Sub<
      output<typeof Z.DeleteKnowledgeSourceResponse>,
      JsonBody<operations['deleteKnowledgeSource']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['deleteKnowledgeSource']['responses'][202]>,
      output<typeof Z.DeleteKnowledgeSourceResponse>
    >,
  ];
  'reingestKnowledgeSource path': [
    Sub<
      output<typeof Z.ReingestKnowledgeSourceParams>,
      NonNullable<operations['reingestKnowledgeSource']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['reingestKnowledgeSource']['parameters']['path']>,
      output<typeof Z.ReingestKnowledgeSourceParams>
    >,
  ];
  'reingestKnowledgeSource header': [
    Sub<
      output<typeof Z.ReingestKnowledgeSourceHeader>,
      NonNullable<operations['reingestKnowledgeSource']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['reingestKnowledgeSource']['parameters']['header']>,
      output<typeof Z.ReingestKnowledgeSourceHeader>
    >,
  ];
  'reingestKnowledgeSource response 202': [
    Sub<
      output<typeof Z.ReingestKnowledgeSourceResponse>,
      JsonBody<operations['reingestKnowledgeSource']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['reingestKnowledgeSource']['responses'][202]>,
      output<typeof Z.ReingestKnowledgeSourceResponse>
    >,
  ];
  'listSocialConnections path': [
    Sub<
      output<typeof Z.ListSocialConnectionsParams>,
      NonNullable<operations['listSocialConnections']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listSocialConnections']['parameters']['path']>,
      output<typeof Z.ListSocialConnectionsParams>
    >,
  ];
  'listSocialConnections query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListSocialConnectionsQueryParams>, 'limit'>,
      NonNullable<operations['listSocialConnections']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listSocialConnections']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListSocialConnectionsQueryParams>, 'limit'>
    >,
  ];
  'listSocialConnections response 200': [
    Sub<
      output<typeof Z.ListSocialConnectionsResponse>,
      JsonBody<operations['listSocialConnections']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listSocialConnections']['responses'][200]>,
      output<typeof Z.ListSocialConnectionsResponse>
    >,
  ];
  'startOAuthConnection path': [
    Sub<
      output<typeof Z.StartOAuthConnectionParams>,
      NonNullable<operations['startOAuthConnection']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['startOAuthConnection']['parameters']['path']>,
      output<typeof Z.StartOAuthConnectionParams>
    >,
  ];
  'startOAuthConnection header': [
    Sub<
      output<typeof Z.StartOAuthConnectionHeader>,
      NonNullable<operations['startOAuthConnection']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['startOAuthConnection']['parameters']['header']>,
      output<typeof Z.StartOAuthConnectionHeader>
    >,
  ];
  'startOAuthConnection body': [
    Sub<
      output<typeof Z.StartOAuthConnectionBody>,
      JsonBody<operations['startOAuthConnection']['requestBody']>
    >,
    Sub<
      JsonBody<operations['startOAuthConnection']['requestBody']>,
      output<typeof Z.StartOAuthConnectionBody>
    >,
  ];
  'startOAuthConnection response 200': [
    Sub<
      output<typeof Z.StartOAuthConnectionResponse>,
      JsonBody<operations['startOAuthConnection']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['startOAuthConnection']['responses'][200]>,
      output<typeof Z.StartOAuthConnectionResponse>
    >,
  ];
  'oauthCallback query': [
    Sub<
      output<typeof Z.OauthCallbackQueryParams>,
      NonNullable<operations['oauthCallback']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['oauthCallback']['parameters']['query']>,
      output<typeof Z.OauthCallbackQueryParams>
    >,
  ];
  'getSocialConnection path': [
    Sub<
      output<typeof Z.GetSocialConnectionParams>,
      NonNullable<operations['getSocialConnection']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getSocialConnection']['parameters']['path']>,
      output<typeof Z.GetSocialConnectionParams>
    >,
  ];
  'getSocialConnection response 200': [
    Sub<
      output<typeof Z.GetSocialConnectionResponse>,
      JsonBody<operations['getSocialConnection']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getSocialConnection']['responses'][200]>,
      output<typeof Z.GetSocialConnectionResponse>
    >,
  ];
  'reauthorizeConnection path': [
    Sub<
      output<typeof Z.ReauthorizeConnectionParams>,
      NonNullable<operations['reauthorizeConnection']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['reauthorizeConnection']['parameters']['path']>,
      output<typeof Z.ReauthorizeConnectionParams>
    >,
  ];
  'reauthorizeConnection header': [
    Sub<
      output<typeof Z.ReauthorizeConnectionHeader>,
      NonNullable<operations['reauthorizeConnection']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['reauthorizeConnection']['parameters']['header']>,
      output<typeof Z.ReauthorizeConnectionHeader>
    >,
  ];
  'reauthorizeConnection response 200': [
    Sub<
      output<typeof Z.ReauthorizeConnectionResponse>,
      JsonBody<operations['reauthorizeConnection']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['reauthorizeConnection']['responses'][200]>,
      output<typeof Z.ReauthorizeConnectionResponse>
    >,
  ];
  'disconnectConnection path': [
    Sub<
      output<typeof Z.DisconnectConnectionParams>,
      NonNullable<operations['disconnectConnection']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['disconnectConnection']['parameters']['path']>,
      output<typeof Z.DisconnectConnectionParams>
    >,
  ];
  'disconnectConnection header': [
    Sub<
      output<typeof Z.DisconnectConnectionHeader>,
      NonNullable<operations['disconnectConnection']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['disconnectConnection']['parameters']['header']>,
      output<typeof Z.DisconnectConnectionHeader>
    >,
  ];
  'disconnectConnection response 202': [
    Sub<
      output<typeof Z.DisconnectConnectionResponse>,
      JsonBody<operations['disconnectConnection']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['disconnectConnection']['responses'][202]>,
      output<typeof Z.DisconnectConnectionResponse>
    >,
  ];
  'listWebhookSubscriptions path': [
    Sub<
      output<typeof Z.ListWebhookSubscriptionsParams>,
      NonNullable<operations['listWebhookSubscriptions']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listWebhookSubscriptions']['parameters']['path']>,
      output<typeof Z.ListWebhookSubscriptionsParams>
    >,
  ];
  'listWebhookSubscriptions response 200': [
    Sub<
      output<typeof Z.ListWebhookSubscriptionsResponse>,
      JsonBody<operations['listWebhookSubscriptions']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listWebhookSubscriptions']['responses'][200]>,
      output<typeof Z.ListWebhookSubscriptionsResponse>
    >,
  ];
  'resubscribeWebhooks path': [
    Sub<
      output<typeof Z.ResubscribeWebhooksParams>,
      NonNullable<operations['resubscribeWebhooks']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['resubscribeWebhooks']['parameters']['path']>,
      output<typeof Z.ResubscribeWebhooksParams>
    >,
  ];
  'resubscribeWebhooks header': [
    Sub<
      output<typeof Z.ResubscribeWebhooksHeader>,
      NonNullable<operations['resubscribeWebhooks']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['resubscribeWebhooks']['parameters']['header']>,
      output<typeof Z.ResubscribeWebhooksHeader>
    >,
  ];
  'resubscribeWebhooks response 202': [
    Sub<
      output<typeof Z.ResubscribeWebhooksResponse>,
      JsonBody<operations['resubscribeWebhooks']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['resubscribeWebhooks']['responses'][202]>,
      output<typeof Z.ResubscribeWebhooksResponse>
    >,
  ];
  'listConnectedAccounts path': [
    Sub<
      output<typeof Z.ListConnectedAccountsParams>,
      NonNullable<operations['listConnectedAccounts']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listConnectedAccounts']['parameters']['path']>,
      output<typeof Z.ListConnectedAccountsParams>
    >,
  ];
  'listConnectedAccounts query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListConnectedAccountsQueryParams>, 'limit'>,
      NonNullable<operations['listConnectedAccounts']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listConnectedAccounts']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListConnectedAccountsQueryParams>, 'limit'>
    >,
  ];
  'listConnectedAccounts response 200': [
    Sub<
      output<typeof Z.ListConnectedAccountsResponse>,
      JsonBody<operations['listConnectedAccounts']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listConnectedAccounts']['responses'][200]>,
      output<typeof Z.ListConnectedAccountsResponse>
    >,
  ];
  'getConnectedAccount path': [
    Sub<
      output<typeof Z.GetConnectedAccountParams>,
      NonNullable<operations['getConnectedAccount']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getConnectedAccount']['parameters']['path']>,
      output<typeof Z.GetConnectedAccountParams>
    >,
  ];
  'getConnectedAccount response 200': [
    Sub<
      output<typeof Z.GetConnectedAccountResponse>,
      JsonBody<operations['getConnectedAccount']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getConnectedAccount']['responses'][200]>,
      output<typeof Z.GetConnectedAccountResponse>
    >,
  ];
  'listCapabilitySnapshots path': [
    Sub<
      output<typeof Z.ListCapabilitySnapshotsParams>,
      NonNullable<operations['listCapabilitySnapshots']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listCapabilitySnapshots']['parameters']['path']>,
      output<typeof Z.ListCapabilitySnapshotsParams>
    >,
  ];
  'listCapabilitySnapshots query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListCapabilitySnapshotsQueryParams>, 'latest' | 'limit'>,
      NonNullable<operations['listCapabilitySnapshots']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listCapabilitySnapshots']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListCapabilitySnapshotsQueryParams>, 'latest' | 'limit'>
    >,
  ];
  'listCapabilitySnapshots response 200': [
    Sub<
      output<typeof Z.ListCapabilitySnapshotsResponse>,
      JsonBody<operations['listCapabilitySnapshots']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listCapabilitySnapshots']['responses'][200]>,
      output<typeof Z.ListCapabilitySnapshotsResponse>
    >,
  ];
  'probeCapabilities path': [
    Sub<
      output<typeof Z.ProbeCapabilitiesParams>,
      NonNullable<operations['probeCapabilities']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['probeCapabilities']['parameters']['path']>,
      output<typeof Z.ProbeCapabilitiesParams>
    >,
  ];
  'probeCapabilities header': [
    Sub<
      output<typeof Z.ProbeCapabilitiesHeader>,
      NonNullable<operations['probeCapabilities']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['probeCapabilities']['parameters']['header']>,
      output<typeof Z.ProbeCapabilitiesHeader>
    >,
  ];
  'probeCapabilities response 202': [
    Sub<
      output<typeof Z.ProbeCapabilitiesResponse>,
      JsonBody<operations['probeCapabilities']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['probeCapabilities']['responses'][202]>,
      output<typeof Z.ProbeCapabilitiesResponse>
    >,
  ];
  'listPolicyRules path': [
    Sub<
      output<typeof Z.ListPolicyRulesParams>,
      NonNullable<operations['listPolicyRules']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listPolicyRules']['parameters']['path']>,
      output<typeof Z.ListPolicyRulesParams>
    >,
  ];
  'listPolicyRules query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListPolicyRulesQueryParams>, 'limit'>,
      NonNullable<operations['listPolicyRules']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listPolicyRules']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListPolicyRulesQueryParams>, 'limit'>
    >,
  ];
  'listPolicyRules response 200': [
    Sub<
      output<typeof Z.ListPolicyRulesResponse>,
      JsonBody<operations['listPolicyRules']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listPolicyRules']['responses'][200]>,
      output<typeof Z.ListPolicyRulesResponse>
    >,
  ];
  'createPolicyRuleVersion path': [
    Sub<
      output<typeof Z.CreatePolicyRuleVersionParams>,
      NonNullable<operations['createPolicyRuleVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createPolicyRuleVersion']['parameters']['path']>,
      output<typeof Z.CreatePolicyRuleVersionParams>
    >,
  ];
  'createPolicyRuleVersion header': [
    Sub<
      output<typeof Z.CreatePolicyRuleVersionHeader>,
      NonNullable<operations['createPolicyRuleVersion']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createPolicyRuleVersion']['parameters']['header']>,
      output<typeof Z.CreatePolicyRuleVersionHeader>
    >,
  ];
  'createPolicyRuleVersion body': [
    Sub<
      output<typeof Z.CreatePolicyRuleVersionBody>,
      JsonBody<operations['createPolicyRuleVersion']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createPolicyRuleVersion']['requestBody']>,
      output<typeof Z.CreatePolicyRuleVersionBody>
    >,
  ];
  'createPolicyRuleVersion response 201': [
    Sub<
      output<typeof Z.CreatePolicyRuleVersionResponse>,
      JsonBody<operations['createPolicyRuleVersion']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createPolicyRuleVersion']['responses'][201]>,
      output<typeof Z.CreatePolicyRuleVersionResponse>
    >,
  ];
  'getAutonomySettings path': [
    Sub<
      output<typeof Z.GetAutonomySettingsParams>,
      NonNullable<operations['getAutonomySettings']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getAutonomySettings']['parameters']['path']>,
      output<typeof Z.GetAutonomySettingsParams>
    >,
  ];
  'getAutonomySettings response 200': [
    Sub<
      output<typeof Z.GetAutonomySettingsResponse>,
      JsonBody<operations['getAutonomySettings']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getAutonomySettings']['responses'][200]>,
      output<typeof Z.GetAutonomySettingsResponse>
    >,
  ];
  'listAutonomySettingsVersions path': [
    Sub<
      output<typeof Z.ListAutonomySettingsVersionsParams>,
      NonNullable<operations['listAutonomySettingsVersions']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listAutonomySettingsVersions']['parameters']['path']>,
      output<typeof Z.ListAutonomySettingsVersionsParams>
    >,
  ];
  'listAutonomySettingsVersions query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListAutonomySettingsVersionsQueryParams>, 'limit'>,
      NonNullable<operations['listAutonomySettingsVersions']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listAutonomySettingsVersions']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListAutonomySettingsVersionsQueryParams>, 'limit'>
    >,
  ];
  'listAutonomySettingsVersions response 200': [
    Sub<
      output<typeof Z.ListAutonomySettingsVersionsResponse>,
      JsonBody<operations['listAutonomySettingsVersions']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listAutonomySettingsVersions']['responses'][200]>,
      output<typeof Z.ListAutonomySettingsVersionsResponse>
    >,
  ];
  'createAutonomySettingsVersion path': [
    Sub<
      output<typeof Z.CreateAutonomySettingsVersionParams>,
      NonNullable<operations['createAutonomySettingsVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createAutonomySettingsVersion']['parameters']['path']>,
      output<typeof Z.CreateAutonomySettingsVersionParams>
    >,
  ];
  'createAutonomySettingsVersion header': [
    Sub<
      output<typeof Z.CreateAutonomySettingsVersionHeader>,
      NonNullable<operations['createAutonomySettingsVersion']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createAutonomySettingsVersion']['parameters']['header']>,
      output<typeof Z.CreateAutonomySettingsVersionHeader>
    >,
  ];
  'createAutonomySettingsVersion body': [
    Sub<
      output<typeof Z.CreateAutonomySettingsVersionBody>,
      JsonBody<operations['createAutonomySettingsVersion']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createAutonomySettingsVersion']['requestBody']>,
      output<typeof Z.CreateAutonomySettingsVersionBody>
    >,
  ];
  'createAutonomySettingsVersion response 201': [
    Sub<
      output<typeof Z.CreateAutonomySettingsVersionResponse>,
      JsonBody<operations['createAutonomySettingsVersion']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createAutonomySettingsVersion']['responses'][201]>,
      output<typeof Z.CreateAutonomySettingsVersionResponse>
    >,
  ];
  'listPauses query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListPausesQueryParams>, 'active' | 'limit'>,
      NonNullable<operations['listPauses']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listPauses']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListPausesQueryParams>, 'active' | 'limit'>
    >,
  ];
  'listPauses response 200': [
    Sub<output<typeof Z.ListPausesResponse>, JsonBody<operations['listPauses']['responses'][200]>>,
    Sub<JsonBody<operations['listPauses']['responses'][200]>, output<typeof Z.ListPausesResponse>>,
  ];
  'createPause header': [
    Sub<
      output<typeof Z.CreatePauseHeader>,
      NonNullable<operations['createPause']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createPause']['parameters']['header']>,
      output<typeof Z.CreatePauseHeader>
    >,
  ];
  'createPause body': [
    Sub<output<typeof Z.CreatePauseBody>, JsonBody<operations['createPause']['requestBody']>>,
    Sub<JsonBody<operations['createPause']['requestBody']>, output<typeof Z.CreatePauseBody>>,
  ];
  'createPause response 201': [
    Sub<
      output<typeof Z.CreatePauseResponse>,
      JsonBody<operations['createPause']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createPause']['responses'][201]>,
      output<typeof Z.CreatePauseResponse>
    >,
  ];
  'resumePause path': [
    Sub<
      output<typeof Z.ResumePauseParams>,
      NonNullable<operations['resumePause']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['resumePause']['parameters']['path']>,
      output<typeof Z.ResumePauseParams>
    >,
  ];
  'resumePause header': [
    Sub<
      output<typeof Z.ResumePauseHeader>,
      NonNullable<operations['resumePause']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['resumePause']['parameters']['header']>,
      output<typeof Z.ResumePauseHeader>
    >,
  ];
  'resumePause body': [
    Sub<output<typeof Z.ResumePauseBody>, JsonBody<operations['resumePause']['requestBody']>>,
    Sub<JsonBody<operations['resumePause']['requestBody']>, output<typeof Z.ResumePauseBody>>,
  ];
  'resumePause response 200': [
    Sub<
      output<typeof Z.ResumePauseResponse>,
      JsonBody<operations['resumePause']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['resumePause']['responses'][200]>,
      output<typeof Z.ResumePauseResponse>
    >,
  ];
  'listCampaigns path': [
    Sub<
      output<typeof Z.ListCampaignsParams>,
      NonNullable<operations['listCampaigns']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listCampaigns']['parameters']['path']>,
      output<typeof Z.ListCampaignsParams>
    >,
  ];
  'listCampaigns query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListCampaignsQueryParams>, 'limit'>,
      NonNullable<operations['listCampaigns']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listCampaigns']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListCampaignsQueryParams>, 'limit'>
    >,
  ];
  'listCampaigns response 200': [
    Sub<
      output<typeof Z.ListCampaignsResponse>,
      JsonBody<operations['listCampaigns']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listCampaigns']['responses'][200]>,
      output<typeof Z.ListCampaignsResponse>
    >,
  ];
  'createCampaign path': [
    Sub<
      output<typeof Z.CreateCampaignParams>,
      NonNullable<operations['createCampaign']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createCampaign']['parameters']['path']>,
      output<typeof Z.CreateCampaignParams>
    >,
  ];
  'createCampaign header': [
    Sub<
      output<typeof Z.CreateCampaignHeader>,
      NonNullable<operations['createCampaign']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createCampaign']['parameters']['header']>,
      output<typeof Z.CreateCampaignHeader>
    >,
  ];
  'createCampaign body': [
    Sub<output<typeof Z.CreateCampaignBody>, JsonBody<operations['createCampaign']['requestBody']>>,
    Sub<JsonBody<operations['createCampaign']['requestBody']>, output<typeof Z.CreateCampaignBody>>,
  ];
  'createCampaign response 201': [
    Sub<
      output<typeof Z.CreateCampaignResponse>,
      JsonBody<operations['createCampaign']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createCampaign']['responses'][201]>,
      output<typeof Z.CreateCampaignResponse>
    >,
  ];
  'getCampaign path': [
    Sub<
      output<typeof Z.GetCampaignParams>,
      NonNullable<operations['getCampaign']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getCampaign']['parameters']['path']>,
      output<typeof Z.GetCampaignParams>
    >,
  ];
  'getCampaign response 200': [
    Sub<
      output<typeof Z.GetCampaignResponse>,
      JsonBody<operations['getCampaign']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getCampaign']['responses'][200]>,
      output<typeof Z.GetCampaignResponse>
    >,
  ];
  'updateCampaign path': [
    Sub<
      output<typeof Z.UpdateCampaignParams>,
      NonNullable<operations['updateCampaign']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['updateCampaign']['parameters']['path']>,
      output<typeof Z.UpdateCampaignParams>
    >,
  ];
  'updateCampaign header': [
    Sub<
      output<typeof Z.UpdateCampaignHeader>,
      NonNullable<operations['updateCampaign']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateCampaign']['parameters']['header']>,
      output<typeof Z.UpdateCampaignHeader>
    >,
  ];
  'updateCampaign body': [
    Sub<output<typeof Z.UpdateCampaignBody>, JsonBody<operations['updateCampaign']['requestBody']>>,
    Sub<JsonBody<operations['updateCampaign']['requestBody']>, output<typeof Z.UpdateCampaignBody>>,
  ];
  'updateCampaign response 200': [
    Sub<
      output<typeof Z.UpdateCampaignResponse>,
      JsonBody<operations['updateCampaign']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateCampaign']['responses'][200]>,
      output<typeof Z.UpdateCampaignResponse>
    >,
  ];
  'listContentPillars path': [
    Sub<
      output<typeof Z.ListContentPillarsParams>,
      NonNullable<operations['listContentPillars']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listContentPillars']['parameters']['path']>,
      output<typeof Z.ListContentPillarsParams>
    >,
  ];
  'listContentPillars query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListContentPillarsQueryParams>, 'limit'>,
      NonNullable<operations['listContentPillars']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listContentPillars']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListContentPillarsQueryParams>, 'limit'>
    >,
  ];
  'listContentPillars response 200': [
    Sub<
      output<typeof Z.ListContentPillarsResponse>,
      JsonBody<operations['listContentPillars']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listContentPillars']['responses'][200]>,
      output<typeof Z.ListContentPillarsResponse>
    >,
  ];
  'createContentPillar path': [
    Sub<
      output<typeof Z.CreateContentPillarParams>,
      NonNullable<operations['createContentPillar']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createContentPillar']['parameters']['path']>,
      output<typeof Z.CreateContentPillarParams>
    >,
  ];
  'createContentPillar header': [
    Sub<
      output<typeof Z.CreateContentPillarHeader>,
      NonNullable<operations['createContentPillar']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createContentPillar']['parameters']['header']>,
      output<typeof Z.CreateContentPillarHeader>
    >,
  ];
  'createContentPillar body': [
    Sub<
      output<typeof Z.CreateContentPillarBody>,
      JsonBody<operations['createContentPillar']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createContentPillar']['requestBody']>,
      output<typeof Z.CreateContentPillarBody>
    >,
  ];
  'createContentPillar response 201': [
    Sub<
      output<typeof Z.CreateContentPillarResponse>,
      JsonBody<operations['createContentPillar']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createContentPillar']['responses'][201]>,
      output<typeof Z.CreateContentPillarResponse>
    >,
  ];
  'updateContentPillar path': [
    Sub<
      output<typeof Z.UpdateContentPillarParams>,
      NonNullable<operations['updateContentPillar']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['updateContentPillar']['parameters']['path']>,
      output<typeof Z.UpdateContentPillarParams>
    >,
  ];
  'updateContentPillar header': [
    Sub<
      output<typeof Z.UpdateContentPillarHeader>,
      NonNullable<operations['updateContentPillar']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateContentPillar']['parameters']['header']>,
      output<typeof Z.UpdateContentPillarHeader>
    >,
  ];
  'updateContentPillar body': [
    Sub<
      output<typeof Z.UpdateContentPillarBody>,
      JsonBody<operations['updateContentPillar']['requestBody']>
    >,
    Sub<
      JsonBody<operations['updateContentPillar']['requestBody']>,
      output<typeof Z.UpdateContentPillarBody>
    >,
  ];
  'updateContentPillar response 200': [
    Sub<
      output<typeof Z.UpdateContentPillarResponse>,
      JsonBody<operations['updateContentPillar']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateContentPillar']['responses'][200]>,
      output<typeof Z.UpdateContentPillarResponse>
    >,
  ];
  'listContentItems path': [
    Sub<
      output<typeof Z.ListContentItemsParams>,
      NonNullable<operations['listContentItems']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listContentItems']['parameters']['path']>,
      output<typeof Z.ListContentItemsParams>
    >,
  ];
  'listContentItems query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListContentItemsQueryParams>, 'limit'>,
      NonNullable<operations['listContentItems']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listContentItems']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListContentItemsQueryParams>, 'limit'>
    >,
  ];
  'listContentItems response 200': [
    Sub<
      output<typeof Z.ListContentItemsResponse>,
      JsonBody<operations['listContentItems']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listContentItems']['responses'][200]>,
      output<typeof Z.ListContentItemsResponse>
    >,
  ];
  'createContentItem path': [
    Sub<
      output<typeof Z.CreateContentItemParams>,
      NonNullable<operations['createContentItem']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createContentItem']['parameters']['path']>,
      output<typeof Z.CreateContentItemParams>
    >,
  ];
  'createContentItem header': [
    Sub<
      output<typeof Z.CreateContentItemHeader>,
      NonNullable<operations['createContentItem']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createContentItem']['parameters']['header']>,
      output<typeof Z.CreateContentItemHeader>
    >,
  ];
  'createContentItem body': [
    Sub<
      output<typeof Z.CreateContentItemBody>,
      JsonBody<operations['createContentItem']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createContentItem']['requestBody']>,
      output<typeof Z.CreateContentItemBody>
    >,
  ];
  'createContentItem response 201': [
    Sub<
      output<typeof Z.CreateContentItemResponse>,
      JsonBody<operations['createContentItem']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createContentItem']['responses'][201]>,
      output<typeof Z.CreateContentItemResponse>
    >,
  ];
  'getContentItem path': [
    Sub<
      output<typeof Z.GetContentItemParams>,
      NonNullable<operations['getContentItem']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getContentItem']['parameters']['path']>,
      output<typeof Z.GetContentItemParams>
    >,
  ];
  'getContentItem response 200': [
    Sub<
      output<typeof Z.GetContentItemResponse>,
      JsonBody<operations['getContentItem']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getContentItem']['responses'][200]>,
      output<typeof Z.GetContentItemResponse>
    >,
  ];
  'updateContentItem path': [
    Sub<
      output<typeof Z.UpdateContentItemParams>,
      NonNullable<operations['updateContentItem']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['updateContentItem']['parameters']['path']>,
      output<typeof Z.UpdateContentItemParams>
    >,
  ];
  'updateContentItem header': [
    Sub<
      output<typeof Z.UpdateContentItemHeader>,
      NonNullable<operations['updateContentItem']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateContentItem']['parameters']['header']>,
      output<typeof Z.UpdateContentItemHeader>
    >,
  ];
  'updateContentItem body': [
    Sub<
      output<typeof Z.UpdateContentItemBody>,
      JsonBody<operations['updateContentItem']['requestBody']>
    >,
    Sub<
      JsonBody<operations['updateContentItem']['requestBody']>,
      output<typeof Z.UpdateContentItemBody>
    >,
  ];
  'updateContentItem response 200': [
    Sub<
      output<typeof Z.UpdateContentItemResponse>,
      JsonBody<operations['updateContentItem']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateContentItem']['responses'][200]>,
      output<typeof Z.UpdateContentItemResponse>
    >,
  ];
  'listContentVersions path': [
    Sub<
      output<typeof Z.ListContentVersionsParams>,
      NonNullable<operations['listContentVersions']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listContentVersions']['parameters']['path']>,
      output<typeof Z.ListContentVersionsParams>
    >,
  ];
  'listContentVersions query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListContentVersionsQueryParams>, 'limit'>,
      NonNullable<operations['listContentVersions']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listContentVersions']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListContentVersionsQueryParams>, 'limit'>
    >,
  ];
  'listContentVersions response 200': [
    Sub<
      output<typeof Z.ListContentVersionsResponse>,
      JsonBody<operations['listContentVersions']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listContentVersions']['responses'][200]>,
      output<typeof Z.ListContentVersionsResponse>
    >,
  ];
  'createContentVersion path': [
    Sub<
      output<typeof Z.CreateContentVersionParams>,
      NonNullable<operations['createContentVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createContentVersion']['parameters']['path']>,
      output<typeof Z.CreateContentVersionParams>
    >,
  ];
  'createContentVersion header': [
    Sub<
      output<typeof Z.CreateContentVersionHeader>,
      NonNullable<operations['createContentVersion']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createContentVersion']['parameters']['header']>,
      output<typeof Z.CreateContentVersionHeader>
    >,
  ];
  'createContentVersion body': [
    Sub<
      output<typeof Z.CreateContentVersionBody>,
      JsonBody<operations['createContentVersion']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createContentVersion']['requestBody']>,
      output<typeof Z.CreateContentVersionBody>
    >,
  ];
  'createContentVersion response 201': [
    Sub<
      output<typeof Z.CreateContentVersionResponse>,
      JsonBody<operations['createContentVersion']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createContentVersion']['responses'][201]>,
      output<typeof Z.CreateContentVersionResponse>
    >,
  ];
  'getContentVersion path': [
    Sub<
      output<typeof Z.GetContentVersionParams>,
      NonNullable<operations['getContentVersion']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getContentVersion']['parameters']['path']>,
      output<typeof Z.GetContentVersionParams>
    >,
  ];
  'getContentVersion response 200': [
    Sub<
      output<typeof Z.GetContentVersionResponse>,
      JsonBody<operations['getContentVersion']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getContentVersion']['responses'][200]>,
      output<typeof Z.GetContentVersionResponse>
    >,
  ];
  'listAssets path': [
    Sub<
      output<typeof Z.ListAssetsParams>,
      NonNullable<operations['listAssets']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listAssets']['parameters']['path']>,
      output<typeof Z.ListAssetsParams>
    >,
  ];
  'listAssets query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListAssetsQueryParams>, 'limit'>,
      NonNullable<operations['listAssets']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listAssets']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListAssetsQueryParams>, 'limit'>
    >,
  ];
  'listAssets response 200': [
    Sub<output<typeof Z.ListAssetsResponse>, JsonBody<operations['listAssets']['responses'][200]>>,
    Sub<JsonBody<operations['listAssets']['responses'][200]>, output<typeof Z.ListAssetsResponse>>,
  ];
  'createAssetUpload path': [
    Sub<
      output<typeof Z.CreateAssetUploadParams>,
      NonNullable<operations['createAssetUpload']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createAssetUpload']['parameters']['path']>,
      output<typeof Z.CreateAssetUploadParams>
    >,
  ];
  'createAssetUpload header': [
    Sub<
      output<typeof Z.CreateAssetUploadHeader>,
      NonNullable<operations['createAssetUpload']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createAssetUpload']['parameters']['header']>,
      output<typeof Z.CreateAssetUploadHeader>
    >,
  ];
  'createAssetUpload body': [
    Sub<
      output<typeof Z.CreateAssetUploadBody>,
      JsonBody<operations['createAssetUpload']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createAssetUpload']['requestBody']>,
      output<typeof Z.CreateAssetUploadBody>
    >,
  ];
  'createAssetUpload response 201': [
    Sub<
      output<typeof Z.CreateAssetUploadResponse>,
      JsonBody<operations['createAssetUpload']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createAssetUpload']['responses'][201]>,
      output<typeof Z.CreateAssetUploadResponse>
    >,
  ];
  'completeAssetUpload path': [
    Sub<
      output<typeof Z.CompleteAssetUploadParams>,
      NonNullable<operations['completeAssetUpload']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['completeAssetUpload']['parameters']['path']>,
      output<typeof Z.CompleteAssetUploadParams>
    >,
  ];
  'completeAssetUpload header': [
    Sub<
      output<typeof Z.CompleteAssetUploadHeader>,
      NonNullable<operations['completeAssetUpload']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['completeAssetUpload']['parameters']['header']>,
      output<typeof Z.CompleteAssetUploadHeader>
    >,
  ];
  'completeAssetUpload response 200': [
    Sub<
      output<typeof Z.CompleteAssetUploadResponse>,
      JsonBody<operations['completeAssetUpload']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['completeAssetUpload']['responses'][200]>,
      output<typeof Z.CompleteAssetUploadResponse>
    >,
  ];
  'getAsset path': [
    Sub<output<typeof Z.GetAssetParams>, NonNullable<operations['getAsset']['parameters']['path']>>,
    Sub<NonNullable<operations['getAsset']['parameters']['path']>, output<typeof Z.GetAssetParams>>,
  ];
  'getAsset response 200': [
    Sub<output<typeof Z.GetAssetResponse>, JsonBody<operations['getAsset']['responses'][200]>>,
    Sub<JsonBody<operations['getAsset']['responses'][200]>, output<typeof Z.GetAssetResponse>>,
  ];
  'deleteAsset path': [
    Sub<
      output<typeof Z.DeleteAssetParams>,
      NonNullable<operations['deleteAsset']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['deleteAsset']['parameters']['path']>,
      output<typeof Z.DeleteAssetParams>
    >,
  ];
  'deleteAsset query': [
    Sub<
      output<typeof Z.DeleteAssetQueryParams>,
      NonNullable<operations['deleteAsset']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['deleteAsset']['parameters']['query']>,
      output<typeof Z.DeleteAssetQueryParams>
    >,
  ];
  'deleteAsset header': [
    Sub<
      output<typeof Z.DeleteAssetHeader>,
      NonNullable<operations['deleteAsset']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['deleteAsset']['parameters']['header']>,
      output<typeof Z.DeleteAssetHeader>
    >,
  ];
  'deleteAsset response 202': [
    Sub<
      output<typeof Z.DeleteAssetResponse>,
      JsonBody<operations['deleteAsset']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['deleteAsset']['responses'][202]>,
      output<typeof Z.DeleteAssetResponse>
    >,
  ];
  'updateAsset path': [
    Sub<
      output<typeof Z.UpdateAssetParams>,
      NonNullable<operations['updateAsset']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['updateAsset']['parameters']['path']>,
      output<typeof Z.UpdateAssetParams>
    >,
  ];
  'updateAsset header': [
    Sub<
      output<typeof Z.UpdateAssetHeader>,
      NonNullable<operations['updateAsset']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['updateAsset']['parameters']['header']>,
      output<typeof Z.UpdateAssetHeader>
    >,
  ];
  'updateAsset body': [
    Sub<output<typeof Z.UpdateAssetBody>, JsonBody<operations['updateAsset']['requestBody']>>,
    Sub<JsonBody<operations['updateAsset']['requestBody']>, output<typeof Z.UpdateAssetBody>>,
  ];
  'updateAsset response 200': [
    Sub<
      output<typeof Z.UpdateAssetResponse>,
      JsonBody<operations['updateAsset']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['updateAsset']['responses'][200]>,
      output<typeof Z.UpdateAssetResponse>
    >,
  ];
  'listApprovalRequests path': [
    Sub<
      output<typeof Z.ListApprovalRequestsParams>,
      NonNullable<operations['listApprovalRequests']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listApprovalRequests']['parameters']['path']>,
      output<typeof Z.ListApprovalRequestsParams>
    >,
  ];
  'listApprovalRequests query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListApprovalRequestsQueryParams>, 'limit'>,
      NonNullable<operations['listApprovalRequests']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listApprovalRequests']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListApprovalRequestsQueryParams>, 'limit'>
    >,
  ];
  'listApprovalRequests response 200': [
    Sub<
      output<typeof Z.ListApprovalRequestsResponse>,
      JsonBody<operations['listApprovalRequests']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listApprovalRequests']['responses'][200]>,
      output<typeof Z.ListApprovalRequestsResponse>
    >,
  ];
  'createApprovalRequest path': [
    Sub<
      output<typeof Z.CreateApprovalRequestParams>,
      NonNullable<operations['createApprovalRequest']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createApprovalRequest']['parameters']['path']>,
      output<typeof Z.CreateApprovalRequestParams>
    >,
  ];
  'createApprovalRequest header': [
    Sub<
      output<typeof Z.CreateApprovalRequestHeader>,
      NonNullable<operations['createApprovalRequest']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createApprovalRequest']['parameters']['header']>,
      output<typeof Z.CreateApprovalRequestHeader>
    >,
  ];
  'createApprovalRequest body': [
    Sub<
      output<typeof Z.CreateApprovalRequestBody>,
      JsonBody<operations['createApprovalRequest']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createApprovalRequest']['requestBody']>,
      output<typeof Z.CreateApprovalRequestBody>
    >,
  ];
  'createApprovalRequest response 201': [
    Sub<
      output<typeof Z.CreateApprovalRequestResponse>,
      JsonBody<operations['createApprovalRequest']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createApprovalRequest']['responses'][201]>,
      output<typeof Z.CreateApprovalRequestResponse>
    >,
  ];
  'getApprovalRequest path': [
    Sub<
      output<typeof Z.GetApprovalRequestParams>,
      NonNullable<operations['getApprovalRequest']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getApprovalRequest']['parameters']['path']>,
      output<typeof Z.GetApprovalRequestParams>
    >,
  ];
  'getApprovalRequest response 200': [
    Sub<
      output<typeof Z.GetApprovalRequestResponse>,
      JsonBody<operations['getApprovalRequest']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getApprovalRequest']['responses'][200]>,
      output<typeof Z.GetApprovalRequestResponse>
    >,
  ];
  'approveRequest path': [
    Sub<
      output<typeof Z.ApproveRequestParams>,
      NonNullable<operations['approveRequest']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['approveRequest']['parameters']['path']>,
      output<typeof Z.ApproveRequestParams>
    >,
  ];
  'approveRequest header': [
    Sub<
      output<typeof Z.ApproveRequestHeader>,
      NonNullable<operations['approveRequest']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['approveRequest']['parameters']['header']>,
      output<typeof Z.ApproveRequestHeader>
    >,
  ];
  'approveRequest body': [
    Sub<output<typeof Z.ApproveRequestBody>, JsonBody<operations['approveRequest']['requestBody']>>,
    Sub<JsonBody<operations['approveRequest']['requestBody']>, output<typeof Z.ApproveRequestBody>>,
  ];
  'approveRequest response 200': [
    Sub<
      output<typeof Z.ApproveRequestResponse>,
      JsonBody<operations['approveRequest']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['approveRequest']['responses'][200]>,
      output<typeof Z.ApproveRequestResponse>
    >,
  ];
  'rejectRequest path': [
    Sub<
      output<typeof Z.RejectRequestParams>,
      NonNullable<operations['rejectRequest']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['rejectRequest']['parameters']['path']>,
      output<typeof Z.RejectRequestParams>
    >,
  ];
  'rejectRequest header': [
    Sub<
      output<typeof Z.RejectRequestHeader>,
      NonNullable<operations['rejectRequest']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['rejectRequest']['parameters']['header']>,
      output<typeof Z.RejectRequestHeader>
    >,
  ];
  'rejectRequest body': [
    Sub<output<typeof Z.RejectRequestBody>, JsonBody<operations['rejectRequest']['requestBody']>>,
    Sub<JsonBody<operations['rejectRequest']['requestBody']>, output<typeof Z.RejectRequestBody>>,
  ];
  'rejectRequest response 200': [
    Sub<
      output<typeof Z.RejectRequestResponse>,
      JsonBody<operations['rejectRequest']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['rejectRequest']['responses'][200]>,
      output<typeof Z.RejectRequestResponse>
    >,
  ];
  'requestChanges path': [
    Sub<
      output<typeof Z.RequestChangesParams>,
      NonNullable<operations['requestChanges']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['requestChanges']['parameters']['path']>,
      output<typeof Z.RequestChangesParams>
    >,
  ];
  'requestChanges header': [
    Sub<
      output<typeof Z.RequestChangesHeader>,
      NonNullable<operations['requestChanges']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['requestChanges']['parameters']['header']>,
      output<typeof Z.RequestChangesHeader>
    >,
  ];
  'requestChanges body': [
    Sub<output<typeof Z.RequestChangesBody>, JsonBody<operations['requestChanges']['requestBody']>>,
    Sub<JsonBody<operations['requestChanges']['requestBody']>, output<typeof Z.RequestChangesBody>>,
  ];
  'requestChanges response 200': [
    Sub<
      output<typeof Z.RequestChangesResponse>,
      JsonBody<operations['requestChanges']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['requestChanges']['responses'][200]>,
      output<typeof Z.RequestChangesResponse>
    >,
  ];
  'listApprovalEvents query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListApprovalEventsQueryParams>, 'limit'>,
      NonNullable<operations['listApprovalEvents']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listApprovalEvents']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListApprovalEventsQueryParams>, 'limit'>
    >,
  ];
  'listApprovalEvents response 200': [
    Sub<
      output<typeof Z.ListApprovalEventsResponse>,
      JsonBody<operations['listApprovalEvents']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listApprovalEvents']['responses'][200]>,
      output<typeof Z.ListApprovalEventsResponse>
    >,
  ];
  'listExternalApprovalLinks path': [
    Sub<
      output<typeof Z.ListExternalApprovalLinksParams>,
      NonNullable<operations['listExternalApprovalLinks']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listExternalApprovalLinks']['parameters']['path']>,
      output<typeof Z.ListExternalApprovalLinksParams>
    >,
  ];
  'listExternalApprovalLinks query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListExternalApprovalLinksQueryParams>, 'limit'>,
      NonNullable<operations['listExternalApprovalLinks']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listExternalApprovalLinks']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListExternalApprovalLinksQueryParams>, 'limit'>
    >,
  ];
  'listExternalApprovalLinks response 200': [
    Sub<
      output<typeof Z.ListExternalApprovalLinksResponse>,
      JsonBody<operations['listExternalApprovalLinks']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listExternalApprovalLinks']['responses'][200]>,
      output<typeof Z.ListExternalApprovalLinksResponse>
    >,
  ];
  'createExternalApprovalLink path': [
    Sub<
      output<typeof Z.CreateExternalApprovalLinkParams>,
      NonNullable<operations['createExternalApprovalLink']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createExternalApprovalLink']['parameters']['path']>,
      output<typeof Z.CreateExternalApprovalLinkParams>
    >,
  ];
  'createExternalApprovalLink header': [
    Sub<
      output<typeof Z.CreateExternalApprovalLinkHeader>,
      NonNullable<operations['createExternalApprovalLink']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createExternalApprovalLink']['parameters']['header']>,
      output<typeof Z.CreateExternalApprovalLinkHeader>
    >,
  ];
  'createExternalApprovalLink body': [
    Sub<
      output<typeof Z.CreateExternalApprovalLinkBody>,
      JsonBody<operations['createExternalApprovalLink']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createExternalApprovalLink']['requestBody']>,
      output<typeof Z.CreateExternalApprovalLinkBody>
    >,
  ];
  'createExternalApprovalLink response 201': [
    Sub<
      output<typeof Z.CreateExternalApprovalLinkResponse>,
      JsonBody<operations['createExternalApprovalLink']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createExternalApprovalLink']['responses'][201]>,
      output<typeof Z.CreateExternalApprovalLinkResponse>
    >,
  ];
  'revokeExternalApprovalLink path': [
    Sub<
      output<typeof Z.RevokeExternalApprovalLinkParams>,
      NonNullable<operations['revokeExternalApprovalLink']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['revokeExternalApprovalLink']['parameters']['path']>,
      output<typeof Z.RevokeExternalApprovalLinkParams>
    >,
  ];
  'revokeExternalApprovalLink header': [
    Sub<
      output<typeof Z.RevokeExternalApprovalLinkHeader>,
      NonNullable<operations['revokeExternalApprovalLink']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['revokeExternalApprovalLink']['parameters']['header']>,
      output<typeof Z.RevokeExternalApprovalLinkHeader>
    >,
  ];
  'revokeExternalApprovalLink response 200': [
    Sub<
      output<typeof Z.RevokeExternalApprovalLinkResponse>,
      JsonBody<operations['revokeExternalApprovalLink']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['revokeExternalApprovalLink']['responses'][200]>,
      output<typeof Z.RevokeExternalApprovalLinkResponse>
    >,
  ];
  'getExternalApproval path': [
    Sub<
      output<typeof Z.GetExternalApprovalParams>,
      NonNullable<operations['getExternalApproval']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getExternalApproval']['parameters']['path']>,
      output<typeof Z.GetExternalApprovalParams>
    >,
  ];
  'getExternalApproval response 200': [
    Sub<
      output<typeof Z.GetExternalApprovalResponse>,
      JsonBody<operations['getExternalApproval']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getExternalApproval']['responses'][200]>,
      output<typeof Z.GetExternalApprovalResponse>
    >,
  ];
  'decideExternalApproval path': [
    Sub<
      output<typeof Z.DecideExternalApprovalParams>,
      NonNullable<operations['decideExternalApproval']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['decideExternalApproval']['parameters']['path']>,
      output<typeof Z.DecideExternalApprovalParams>
    >,
  ];
  'decideExternalApproval body': [
    Sub<
      output<typeof Z.DecideExternalApprovalBody>,
      JsonBody<operations['decideExternalApproval']['requestBody']>
    >,
    Sub<
      JsonBody<operations['decideExternalApproval']['requestBody']>,
      output<typeof Z.DecideExternalApprovalBody>
    >,
  ];
  'decideExternalApproval response 200': [
    Sub<
      output<typeof Z.DecideExternalApprovalResponse>,
      JsonBody<operations['decideExternalApproval']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['decideExternalApproval']['responses'][200]>,
      output<typeof Z.DecideExternalApprovalResponse>
    >,
  ];
  'listPublishJobs path': [
    Sub<
      output<typeof Z.ListPublishJobsParams>,
      NonNullable<operations['listPublishJobs']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listPublishJobs']['parameters']['path']>,
      output<typeof Z.ListPublishJobsParams>
    >,
  ];
  'listPublishJobs query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListPublishJobsQueryParams>, 'limit'>,
      NonNullable<operations['listPublishJobs']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listPublishJobs']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListPublishJobsQueryParams>, 'limit'>
    >,
  ];
  'listPublishJobs response 200': [
    Sub<
      output<typeof Z.ListPublishJobsResponse>,
      JsonBody<operations['listPublishJobs']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listPublishJobs']['responses'][200]>,
      output<typeof Z.ListPublishJobsResponse>
    >,
  ];
  'createPublishRequest path': [
    Sub<
      output<typeof Z.CreatePublishRequestParams>,
      NonNullable<operations['createPublishRequest']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['createPublishRequest']['parameters']['path']>,
      output<typeof Z.CreatePublishRequestParams>
    >,
  ];
  'createPublishRequest header': [
    Sub<
      output<typeof Z.CreatePublishRequestHeader>,
      NonNullable<operations['createPublishRequest']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createPublishRequest']['parameters']['header']>,
      output<typeof Z.CreatePublishRequestHeader>
    >,
  ];
  'createPublishRequest body': [
    Sub<
      output<typeof Z.CreatePublishRequestBody>,
      JsonBody<operations['createPublishRequest']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createPublishRequest']['requestBody']>,
      output<typeof Z.CreatePublishRequestBody>
    >,
  ];
  'createPublishRequest response 202': [
    Sub<
      output<typeof Z.CreatePublishRequestResponse>,
      JsonBody<operations['createPublishRequest']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['createPublishRequest']['responses'][202]>,
      output<typeof Z.CreatePublishRequestResponse>
    >,
  ];
  'getPublishJob path': [
    Sub<
      output<typeof Z.GetPublishJobParams>,
      NonNullable<operations['getPublishJob']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getPublishJob']['parameters']['path']>,
      output<typeof Z.GetPublishJobParams>
    >,
  ];
  'getPublishJob response 200': [
    Sub<
      output<typeof Z.GetPublishJobResponse>,
      JsonBody<operations['getPublishJob']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getPublishJob']['responses'][200]>,
      output<typeof Z.GetPublishJobResponse>
    >,
  ];
  'listPublishAttempts path': [
    Sub<
      output<typeof Z.ListPublishAttemptsParams>,
      NonNullable<operations['listPublishAttempts']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listPublishAttempts']['parameters']['path']>,
      output<typeof Z.ListPublishAttemptsParams>
    >,
  ];
  'listPublishAttempts query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListPublishAttemptsQueryParams>, 'limit'>,
      NonNullable<operations['listPublishAttempts']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listPublishAttempts']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListPublishAttemptsQueryParams>, 'limit'>
    >,
  ];
  'listPublishAttempts response 200': [
    Sub<
      output<typeof Z.ListPublishAttemptsResponse>,
      JsonBody<operations['listPublishAttempts']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listPublishAttempts']['responses'][200]>,
      output<typeof Z.ListPublishAttemptsResponse>
    >,
  ];
  'cancelPublishJob path': [
    Sub<
      output<typeof Z.CancelPublishJobParams>,
      NonNullable<operations['cancelPublishJob']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['cancelPublishJob']['parameters']['path']>,
      output<typeof Z.CancelPublishJobParams>
    >,
  ];
  'cancelPublishJob header': [
    Sub<
      output<typeof Z.CancelPublishJobHeader>,
      NonNullable<operations['cancelPublishJob']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['cancelPublishJob']['parameters']['header']>,
      output<typeof Z.CancelPublishJobHeader>
    >,
  ];
  'cancelPublishJob response 200': [
    Sub<
      output<typeof Z.CancelPublishJobResponse>,
      JsonBody<operations['cancelPublishJob']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['cancelPublishJob']['responses'][200]>,
      output<typeof Z.CancelPublishJobResponse>
    >,
  ];
  'retryPublishJob path': [
    Sub<
      output<typeof Z.RetryPublishJobParams>,
      NonNullable<operations['retryPublishJob']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['retryPublishJob']['parameters']['path']>,
      output<typeof Z.RetryPublishJobParams>
    >,
  ];
  'retryPublishJob header': [
    Sub<
      output<typeof Z.RetryPublishJobHeader>,
      NonNullable<operations['retryPublishJob']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['retryPublishJob']['parameters']['header']>,
      output<typeof Z.RetryPublishJobHeader>
    >,
  ];
  'retryPublishJob response 202': [
    Sub<
      output<typeof Z.RetryPublishJobResponse>,
      JsonBody<operations['retryPublishJob']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['retryPublishJob']['responses'][202]>,
      output<typeof Z.RetryPublishJobResponse>
    >,
  ];
  'resolveUnknownOutcome path': [
    Sub<
      output<typeof Z.ResolveUnknownOutcomeParams>,
      NonNullable<operations['resolveUnknownOutcome']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['resolveUnknownOutcome']['parameters']['path']>,
      output<typeof Z.ResolveUnknownOutcomeParams>
    >,
  ];
  'resolveUnknownOutcome header': [
    Sub<
      output<typeof Z.ResolveUnknownOutcomeHeader>,
      NonNullable<operations['resolveUnknownOutcome']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['resolveUnknownOutcome']['parameters']['header']>,
      output<typeof Z.ResolveUnknownOutcomeHeader>
    >,
  ];
  'resolveUnknownOutcome body': [
    Sub<
      output<typeof Z.ResolveUnknownOutcomeBody>,
      JsonBody<operations['resolveUnknownOutcome']['requestBody']>
    >,
    Sub<
      JsonBody<operations['resolveUnknownOutcome']['requestBody']>,
      output<typeof Z.ResolveUnknownOutcomeBody>
    >,
  ];
  'resolveUnknownOutcome response 200': [
    Sub<
      output<typeof Z.ResolveUnknownOutcomeResponse>,
      JsonBody<operations['resolveUnknownOutcome']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['resolveUnknownOutcome']['responses'][200]>,
      output<typeof Z.ResolveUnknownOutcomeResponse>
    >,
  ];
  'getCalendar path': [
    Sub<
      output<typeof Z.GetCalendarParams>,
      NonNullable<operations['getCalendar']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getCalendar']['parameters']['path']>,
      output<typeof Z.GetCalendarParams>
    >,
  ];
  'getCalendar query': [
    Sub<
      DefaultsOptional<output<typeof Z.GetCalendarQueryParams>, 'limit'>,
      NonNullable<operations['getCalendar']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['getCalendar']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.GetCalendarQueryParams>, 'limit'>
    >,
  ];
  'getCalendar response 200': [
    Sub<
      output<typeof Z.GetCalendarResponse>,
      JsonBody<operations['getCalendar']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getCalendar']['responses'][200]>,
      output<typeof Z.GetCalendarResponse>
    >,
  ];
  'listPublishedPosts path': [
    Sub<
      output<typeof Z.ListPublishedPostsParams>,
      NonNullable<operations['listPublishedPosts']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listPublishedPosts']['parameters']['path']>,
      output<typeof Z.ListPublishedPostsParams>
    >,
  ];
  'listPublishedPosts query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListPublishedPostsQueryParams>, 'limit'>,
      NonNullable<operations['listPublishedPosts']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listPublishedPosts']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListPublishedPostsQueryParams>, 'limit'>
    >,
  ];
  'listPublishedPosts response 200': [
    Sub<
      output<typeof Z.ListPublishedPostsResponse>,
      JsonBody<operations['listPublishedPosts']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listPublishedPosts']['responses'][200]>,
      output<typeof Z.ListPublishedPostsResponse>
    >,
  ];
  'getPublishedPost path': [
    Sub<
      output<typeof Z.GetPublishedPostParams>,
      NonNullable<operations['getPublishedPost']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getPublishedPost']['parameters']['path']>,
      output<typeof Z.GetPublishedPostParams>
    >,
  ];
  'getPublishedPost response 200': [
    Sub<
      output<typeof Z.GetPublishedPostResponse>,
      JsonBody<operations['getPublishedPost']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getPublishedPost']['responses'][200]>,
      output<typeof Z.GetPublishedPostResponse>
    >,
  ];
  'listPostMetrics path': [
    Sub<
      output<typeof Z.ListPostMetricsParams>,
      NonNullable<operations['listPostMetrics']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listPostMetrics']['parameters']['path']>,
      output<typeof Z.ListPostMetricsParams>
    >,
  ];
  'listPostMetrics query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListPostMetricsQueryParams>, 'limit'>,
      NonNullable<operations['listPostMetrics']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listPostMetrics']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListPostMetricsQueryParams>, 'limit'>
    >,
  ];
  'listPostMetrics response 200': [
    Sub<
      output<typeof Z.ListPostMetricsResponse>,
      JsonBody<operations['listPostMetrics']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listPostMetrics']['responses'][200]>,
      output<typeof Z.ListPostMetricsResponse>
    >,
  ];
  'listAssistedTasks path': [
    Sub<
      output<typeof Z.ListAssistedTasksParams>,
      NonNullable<operations['listAssistedTasks']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['listAssistedTasks']['parameters']['path']>,
      output<typeof Z.ListAssistedTasksParams>
    >,
  ];
  'listAssistedTasks query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListAssistedTasksQueryParams>, 'limit'>,
      NonNullable<operations['listAssistedTasks']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listAssistedTasks']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListAssistedTasksQueryParams>, 'limit'>
    >,
  ];
  'listAssistedTasks response 200': [
    Sub<
      output<typeof Z.ListAssistedTasksResponse>,
      JsonBody<operations['listAssistedTasks']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listAssistedTasks']['responses'][200]>,
      output<typeof Z.ListAssistedTasksResponse>
    >,
  ];
  'getAssistedTask path': [
    Sub<
      output<typeof Z.GetAssistedTaskParams>,
      NonNullable<operations['getAssistedTask']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getAssistedTask']['parameters']['path']>,
      output<typeof Z.GetAssistedTaskParams>
    >,
  ];
  'getAssistedTask response 200': [
    Sub<
      output<typeof Z.GetAssistedTaskResponse>,
      JsonBody<operations['getAssistedTask']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getAssistedTask']['responses'][200]>,
      output<typeof Z.GetAssistedTaskResponse>
    >,
  ];
  'getPublishKit path': [
    Sub<
      output<typeof Z.GetPublishKitParams>,
      NonNullable<operations['getPublishKit']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getPublishKit']['parameters']['path']>,
      output<typeof Z.GetPublishKitParams>
    >,
  ];
  'getPublishKit response 200': [
    Sub<
      output<typeof Z.GetPublishKitResponse>,
      JsonBody<operations['getPublishKit']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getPublishKit']['responses'][200]>,
      output<typeof Z.GetPublishKitResponse>
    >,
  ];
  'completeAssistedTask path': [
    Sub<
      output<typeof Z.CompleteAssistedTaskParams>,
      NonNullable<operations['completeAssistedTask']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['completeAssistedTask']['parameters']['path']>,
      output<typeof Z.CompleteAssistedTaskParams>
    >,
  ];
  'completeAssistedTask header': [
    Sub<
      output<typeof Z.CompleteAssistedTaskHeader>,
      NonNullable<operations['completeAssistedTask']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['completeAssistedTask']['parameters']['header']>,
      output<typeof Z.CompleteAssistedTaskHeader>
    >,
  ];
  'completeAssistedTask body': [
    Sub<
      output<typeof Z.CompleteAssistedTaskBody>,
      JsonBody<operations['completeAssistedTask']['requestBody']>
    >,
    Sub<
      JsonBody<operations['completeAssistedTask']['requestBody']>,
      output<typeof Z.CompleteAssistedTaskBody>
    >,
  ];
  'completeAssistedTask response 200': [
    Sub<
      output<typeof Z.CompleteAssistedTaskResponse>,
      JsonBody<operations['completeAssistedTask']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['completeAssistedTask']['responses'][200]>,
      output<typeof Z.CompleteAssistedTaskResponse>
    >,
  ];
  'listAuditEvents query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListAuditEventsQueryParams>, 'limit'>,
      NonNullable<operations['listAuditEvents']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listAuditEvents']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListAuditEventsQueryParams>, 'limit'>
    >,
  ];
  'listAuditEvents response 200': [
    Sub<
      output<typeof Z.ListAuditEventsResponse>,
      JsonBody<operations['listAuditEvents']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listAuditEvents']['responses'][200]>,
      output<typeof Z.ListAuditEventsResponse>
    >,
  ];
  'getAuditEvent path': [
    Sub<
      output<typeof Z.GetAuditEventParams>,
      NonNullable<operations['getAuditEvent']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getAuditEvent']['parameters']['path']>,
      output<typeof Z.GetAuditEventParams>
    >,
  ];
  'getAuditEvent response 200': [
    Sub<
      output<typeof Z.GetAuditEventResponse>,
      JsonBody<operations['getAuditEvent']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getAuditEvent']['responses'][200]>,
      output<typeof Z.GetAuditEventResponse>
    >,
  ];
  'exportAuditEvents header': [
    Sub<
      output<typeof Z.ExportAuditEventsHeader>,
      NonNullable<operations['exportAuditEvents']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['exportAuditEvents']['parameters']['header']>,
      output<typeof Z.ExportAuditEventsHeader>
    >,
  ];
  'exportAuditEvents body': [
    Sub<
      DefaultsOptional<output<typeof Z.ExportAuditEventsBody>, 'format'>,
      JsonBody<operations['exportAuditEvents']['requestBody']>
    >,
    Sub<
      JsonBody<operations['exportAuditEvents']['requestBody']>,
      DefaultsOptional<output<typeof Z.ExportAuditEventsBody>, 'format'>
    >,
  ];
  'exportAuditEvents response 202': [
    Sub<
      output<typeof Z.ExportAuditEventsResponse>,
      JsonBody<operations['exportAuditEvents']['responses'][202]>
    >,
    Sub<
      JsonBody<operations['exportAuditEvents']['responses'][202]>,
      output<typeof Z.ExportAuditEventsResponse>
    >,
  ];
  'listDataRequests query': [
    Sub<
      DefaultsOptional<output<typeof Z.ListDataRequestsQueryParams>, 'limit'>,
      NonNullable<operations['listDataRequests']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['listDataRequests']['parameters']['query']>,
      DefaultsOptional<output<typeof Z.ListDataRequestsQueryParams>, 'limit'>
    >,
  ];
  'listDataRequests response 200': [
    Sub<
      output<typeof Z.ListDataRequestsResponse>,
      JsonBody<operations['listDataRequests']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['listDataRequests']['responses'][200]>,
      output<typeof Z.ListDataRequestsResponse>
    >,
  ];
  'createDataRequest header': [
    Sub<
      output<typeof Z.CreateDataRequestHeader>,
      NonNullable<operations['createDataRequest']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['createDataRequest']['parameters']['header']>,
      output<typeof Z.CreateDataRequestHeader>
    >,
  ];
  'createDataRequest body': [
    Sub<
      output<typeof Z.CreateDataRequestBody>,
      JsonBody<operations['createDataRequest']['requestBody']>
    >,
    Sub<
      JsonBody<operations['createDataRequest']['requestBody']>,
      output<typeof Z.CreateDataRequestBody>
    >,
  ];
  'createDataRequest response 201': [
    Sub<
      output<typeof Z.CreateDataRequestResponse>,
      JsonBody<operations['createDataRequest']['responses'][201]>
    >,
    Sub<
      JsonBody<operations['createDataRequest']['responses'][201]>,
      output<typeof Z.CreateDataRequestResponse>
    >,
  ];
  'getDataRequest path': [
    Sub<
      output<typeof Z.GetDataRequestParams>,
      NonNullable<operations['getDataRequest']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['getDataRequest']['parameters']['path']>,
      output<typeof Z.GetDataRequestParams>
    >,
  ];
  'getDataRequest response 200': [
    Sub<
      output<typeof Z.GetDataRequestResponse>,
      JsonBody<operations['getDataRequest']['responses'][200]>
    >,
    Sub<
      JsonBody<operations['getDataRequest']['responses'][200]>,
      output<typeof Z.GetDataRequestResponse>
    >,
  ];
  'getJob path': [
    Sub<output<typeof Z.GetJobParams>, NonNullable<operations['getJob']['parameters']['path']>>,
    Sub<NonNullable<operations['getJob']['parameters']['path']>, output<typeof Z.GetJobParams>>,
  ];
  'getJob header': [
    Sub<output<typeof Z.GetJobHeader>, NonNullable<operations['getJob']['parameters']['header']>>,
    Sub<NonNullable<operations['getJob']['parameters']['header']>, output<typeof Z.GetJobHeader>>,
  ];
  'getJob response 200': [
    Sub<output<typeof Z.GetJobResponse>, JsonBody<operations['getJob']['responses'][200]>>,
    Sub<JsonBody<operations['getJob']['responses'][200]>, output<typeof Z.GetJobResponse>>,
  ];
  'streamEvents query': [
    Sub<
      output<typeof Z.StreamEventsQueryParams>,
      NonNullable<operations['streamEvents']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['streamEvents']['parameters']['query']>,
      output<typeof Z.StreamEventsQueryParams>
    >,
  ];
  'streamEvents header': [
    Sub<
      output<typeof Z.StreamEventsHeader>,
      NonNullable<operations['streamEvents']['parameters']['header']>
    >,
    Sub<
      NonNullable<operations['streamEvents']['parameters']['header']>,
      output<typeof Z.StreamEventsHeader>
    >,
  ];
  'verifyWebhookSubscription path': [
    Sub<
      output<typeof Z.VerifyWebhookSubscriptionParams>,
      NonNullable<operations['verifyWebhookSubscription']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['verifyWebhookSubscription']['parameters']['path']>,
      output<typeof Z.VerifyWebhookSubscriptionParams>
    >,
  ];
  'verifyWebhookSubscription query': [
    Sub<
      output<typeof Z.VerifyWebhookSubscriptionQueryParams>,
      NonNullable<operations['verifyWebhookSubscription']['parameters']['query']>
    >,
    Sub<
      NonNullable<operations['verifyWebhookSubscription']['parameters']['query']>,
      output<typeof Z.VerifyWebhookSubscriptionQueryParams>
    >,
  ];
  'receiveWebhook path': [
    Sub<
      output<typeof Z.ReceiveWebhookParams>,
      NonNullable<operations['receiveWebhook']['parameters']['path']>
    >,
    Sub<
      NonNullable<operations['receiveWebhook']['parameters']['path']>,
      output<typeof Z.ReceiveWebhookParams>
    >,
  ];
  'receiveWebhook body': [
    Sub<output<typeof Z.ReceiveWebhookBody>, JsonBody<operations['receiveWebhook']['requestBody']>>,
    Sub<JsonBody<operations['receiveWebhook']['requestBody']>, output<typeof Z.ReceiveWebhookBody>>,
  ];
}
