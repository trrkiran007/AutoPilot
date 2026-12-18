// GENERATED FILE. DO NOT EDIT. Source: docs/03-build-pack/contracts/openapi.yaml (sha256 48dbb9f1a40c1807e3b7a0fde29ce7e68092615e8dc96f89a5ab40700786a2bf).
// Generators: @redocly/cli@2.91.0, openapi-typescript@7.13.0, orval@8.53.0, prettier@3.10.2. Regenerate with: pnpm contracts:generate
import type { output } from 'zod';
import type { components, operations } from './types.gen.js';
import type * as Z from './zod.gen.js';

/** `A`, if `A` is assignable to `B`; a compile error naming the row otherwise. */
type Sub<A extends B, B> = A;
/** Flattens intersections, recursively, so two spellings of one type compare equal. */
type Norm<T> = T extends readonly (infer E)[]
  ? Norm<E>[]
  : T extends object
    ? { [K in keyof T]: Norm<T[K]> }
    : T;
/**
 * Identical types after Norm. Mutual assignability alone misses an extra optional member on one side (AC-42).
 */
type Equal<A, B> =
  (<T>() => T extends Norm<A> ? 1 : 2) extends <T>() => T extends Norm<B> ? 1 : 2 ? true : false;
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
    Sub<Equal<output<typeof Z.Error>, components['schemas']['Error']>, true>,
  ];
  'schema ValidationFailedDetails': [
    Sub<output<typeof Z.ValidationFailedDetails>, components['schemas']['ValidationFailedDetails']>,
    Sub<components['schemas']['ValidationFailedDetails'], output<typeof Z.ValidationFailedDetails>>,
    Sub<
      Equal<
        output<typeof Z.ValidationFailedDetails>,
        components['schemas']['ValidationFailedDetails']
      >,
      true
    >,
  ];
  'schema ErrorCode': [
    Sub<output<typeof Z.ErrorCode>, components['schemas']['ErrorCode']>,
    Sub<components['schemas']['ErrorCode'], output<typeof Z.ErrorCode>>,
    Sub<Equal<output<typeof Z.ErrorCode>, components['schemas']['ErrorCode']>, true>,
  ];
  'schema PageInfo': [
    Sub<output<typeof Z.PageInfo>, components['schemas']['PageInfo']>,
    Sub<components['schemas']['PageInfo'], output<typeof Z.PageInfo>>,
    Sub<Equal<output<typeof Z.PageInfo>, components['schemas']['PageInfo']>, true>,
  ];
  'schema Job': [
    Sub<output<typeof Z.Job>, components['schemas']['Job']>,
    Sub<components['schemas']['Job'], output<typeof Z.Job>>,
    Sub<Equal<output<typeof Z.Job>, components['schemas']['Job']>, true>,
  ];
  'schema JobAccepted': [
    Sub<output<typeof Z.JobAccepted>, components['schemas']['JobAccepted']>,
    Sub<components['schemas']['JobAccepted'], output<typeof Z.JobAccepted>>,
    Sub<Equal<output<typeof Z.JobAccepted>, components['schemas']['JobAccepted']>, true>,
  ];
  'schema Role': [
    Sub<output<typeof Z.Role>, components['schemas']['Role']>,
    Sub<components['schemas']['Role'], output<typeof Z.Role>>,
    Sub<Equal<output<typeof Z.Role>, components['schemas']['Role']>, true>,
  ];
  'schema Platform': [
    Sub<output<typeof Z.Platform>, components['schemas']['Platform']>,
    Sub<components['schemas']['Platform'], output<typeof Z.Platform>>,
    Sub<Equal<output<typeof Z.Platform>, components['schemas']['Platform']>, true>,
  ];
  'schema Me': [
    Sub<output<typeof Z.Me>, components['schemas']['Me']>,
    Sub<components['schemas']['Me'], output<typeof Z.Me>>,
    Sub<Equal<output<typeof Z.Me>, components['schemas']['Me']>, true>,
  ];
  'schema Session': [
    Sub<output<typeof Z.Session>, components['schemas']['Session']>,
    Sub<components['schemas']['Session'], output<typeof Z.Session>>,
    Sub<Equal<output<typeof Z.Session>, components['schemas']['Session']>, true>,
  ];
  'schema OtpStartRequest': [
    Sub<output<typeof Z.OtpStartRequest>, components['schemas']['OtpStartRequest']>,
    Sub<components['schemas']['OtpStartRequest'], output<typeof Z.OtpStartRequest>>,
    Sub<Equal<output<typeof Z.OtpStartRequest>, components['schemas']['OtpStartRequest']>, true>,
  ];
  'schema OtpVerifyRequest': [
    Sub<output<typeof Z.OtpVerifyRequest>, components['schemas']['OtpVerifyRequest']>,
    Sub<components['schemas']['OtpVerifyRequest'], output<typeof Z.OtpVerifyRequest>>,
    Sub<Equal<output<typeof Z.OtpVerifyRequest>, components['schemas']['OtpVerifyRequest']>, true>,
  ];
  'schema SessionCreated': [
    Sub<output<typeof Z.SessionCreated>, components['schemas']['SessionCreated']>,
    Sub<components['schemas']['SessionCreated'], output<typeof Z.SessionCreated>>,
    Sub<Equal<output<typeof Z.SessionCreated>, components['schemas']['SessionCreated']>, true>,
  ];
  'schema Tenant': [
    Sub<output<typeof Z.Tenant>, components['schemas']['Tenant']>,
    Sub<components['schemas']['Tenant'], output<typeof Z.Tenant>>,
    Sub<Equal<output<typeof Z.Tenant>, components['schemas']['Tenant']>, true>,
  ];
  'schema TenantUpdate': [
    Sub<output<typeof Z.TenantUpdate>, components['schemas']['TenantUpdate']>,
    Sub<components['schemas']['TenantUpdate'], output<typeof Z.TenantUpdate>>,
    Sub<Equal<output<typeof Z.TenantUpdate>, components['schemas']['TenantUpdate']>, true>,
  ];
  'schema Entitlement': [
    Sub<output<typeof Z.Entitlement>, components['schemas']['Entitlement']>,
    Sub<components['schemas']['Entitlement'], output<typeof Z.Entitlement>>,
    Sub<Equal<output<typeof Z.Entitlement>, components['schemas']['Entitlement']>, true>,
  ];
  'schema EntitlementSet': [
    Sub<output<typeof Z.EntitlementSet>, components['schemas']['EntitlementSet']>,
    Sub<components['schemas']['EntitlementSet'], output<typeof Z.EntitlementSet>>,
    Sub<Equal<output<typeof Z.EntitlementSet>, components['schemas']['EntitlementSet']>, true>,
  ];
  'schema Meter': [
    Sub<output<typeof Z.Meter>, components['schemas']['Meter']>,
    Sub<components['schemas']['Meter'], output<typeof Z.Meter>>,
    Sub<Equal<output<typeof Z.Meter>, components['schemas']['Meter']>, true>,
  ];
  'schema UsageMeter': [
    Sub<output<typeof Z.UsageMeter>, components['schemas']['UsageMeter']>,
    Sub<components['schemas']['UsageMeter'], output<typeof Z.UsageMeter>>,
    Sub<Equal<output<typeof Z.UsageMeter>, components['schemas']['UsageMeter']>, true>,
  ];
  'schema UsageLedgerEntry': [
    Sub<output<typeof Z.UsageLedgerEntry>, components['schemas']['UsageLedgerEntry']>,
    Sub<components['schemas']['UsageLedgerEntry'], output<typeof Z.UsageLedgerEntry>>,
    Sub<Equal<output<typeof Z.UsageLedgerEntry>, components['schemas']['UsageLedgerEntry']>, true>,
  ];
  'schema Workspace': [
    Sub<output<typeof Z.Workspace>, components['schemas']['Workspace']>,
    Sub<components['schemas']['Workspace'], output<typeof Z.Workspace>>,
    Sub<Equal<output<typeof Z.Workspace>, components['schemas']['Workspace']>, true>,
  ];
  'schema WorkspaceCreate': [
    Sub<output<typeof Z.WorkspaceCreate>, components['schemas']['WorkspaceCreate']>,
    Sub<components['schemas']['WorkspaceCreate'], output<typeof Z.WorkspaceCreate>>,
    Sub<Equal<output<typeof Z.WorkspaceCreate>, components['schemas']['WorkspaceCreate']>, true>,
  ];
  'schema WorkspaceUpdate': [
    Sub<output<typeof Z.WorkspaceUpdate>, components['schemas']['WorkspaceUpdate']>,
    Sub<components['schemas']['WorkspaceUpdate'], output<typeof Z.WorkspaceUpdate>>,
    Sub<Equal<output<typeof Z.WorkspaceUpdate>, components['schemas']['WorkspaceUpdate']>, true>,
  ];
  'schema Membership': [
    Sub<output<typeof Z.Membership>, components['schemas']['Membership']>,
    Sub<components['schemas']['Membership'], output<typeof Z.Membership>>,
    Sub<Equal<output<typeof Z.Membership>, components['schemas']['Membership']>, true>,
  ];
  'schema Invitation': [
    Sub<output<typeof Z.Invitation>, components['schemas']['Invitation']>,
    Sub<components['schemas']['Invitation'], output<typeof Z.Invitation>>,
    Sub<Equal<output<typeof Z.Invitation>, components['schemas']['Invitation']>, true>,
  ];
  'schema InvitationCreate': [
    Sub<output<typeof Z.InvitationCreate>, components['schemas']['InvitationCreate']>,
    Sub<components['schemas']['InvitationCreate'], output<typeof Z.InvitationCreate>>,
    Sub<Equal<output<typeof Z.InvitationCreate>, components['schemas']['InvitationCreate']>, true>,
  ];
  'schema Brand': [
    Sub<output<typeof Z.Brand>, components['schemas']['Brand']>,
    Sub<components['schemas']['Brand'], output<typeof Z.Brand>>,
    Sub<Equal<output<typeof Z.Brand>, components['schemas']['Brand']>, true>,
  ];
  'schema BrandCreate': [
    Sub<output<typeof Z.BrandCreate>, components['schemas']['BrandCreate']>,
    Sub<components['schemas']['BrandCreate'], output<typeof Z.BrandCreate>>,
    Sub<Equal<output<typeof Z.BrandCreate>, components['schemas']['BrandCreate']>, true>,
  ];
  'schema BrandUpdate': [
    Sub<output<typeof Z.BrandUpdate>, components['schemas']['BrandUpdate']>,
    Sub<components['schemas']['BrandUpdate'], output<typeof Z.BrandUpdate>>,
    Sub<Equal<output<typeof Z.BrandUpdate>, components['schemas']['BrandUpdate']>, true>,
  ];
  'schema FieldProvenance': [
    Sub<output<typeof Z.FieldProvenance>, components['schemas']['FieldProvenance']>,
    Sub<components['schemas']['FieldProvenance'], output<typeof Z.FieldProvenance>>,
    Sub<Equal<output<typeof Z.FieldProvenance>, components['schemas']['FieldProvenance']>, true>,
  ];
  'schema BrandProfileContent': [
    Sub<output<typeof Z.BrandProfileContent>, components['schemas']['BrandProfileContent']>,
    Sub<components['schemas']['BrandProfileContent'], output<typeof Z.BrandProfileContent>>,
    Sub<
      Equal<output<typeof Z.BrandProfileContent>, components['schemas']['BrandProfileContent']>,
      true
    >,
  ];
  'schema BrandProfileFieldProvenance': [
    Sub<
      output<typeof Z.BrandProfileFieldProvenance>,
      components['schemas']['BrandProfileFieldProvenance']
    >,
    Sub<
      components['schemas']['BrandProfileFieldProvenance'],
      output<typeof Z.BrandProfileFieldProvenance>
    >,
    Sub<
      Equal<
        output<typeof Z.BrandProfileFieldProvenance>,
        components['schemas']['BrandProfileFieldProvenance']
      >,
      true
    >,
  ];
  'schema BrandProfileVersion': [
    Sub<output<typeof Z.BrandProfileVersion>, components['schemas']['BrandProfileVersion']>,
    Sub<components['schemas']['BrandProfileVersion'], output<typeof Z.BrandProfileVersion>>,
    Sub<
      Equal<output<typeof Z.BrandProfileVersion>, components['schemas']['BrandProfileVersion']>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.BrandProfileVersionCreate>,
        components['schemas']['BrandProfileVersionCreate']
      >,
      true
    >,
  ];
  'schema BrandRuleKind': [
    Sub<output<typeof Z.BrandRuleKind>, components['schemas']['BrandRuleKind']>,
    Sub<components['schemas']['BrandRuleKind'], output<typeof Z.BrandRuleKind>>,
    Sub<Equal<output<typeof Z.BrandRuleKind>, components['schemas']['BrandRuleKind']>, true>,
  ];
  'schema BrandRule': [
    Sub<output<typeof Z.BrandRule>, components['schemas']['BrandRule']>,
    Sub<components['schemas']['BrandRule'], output<typeof Z.BrandRule>>,
    Sub<Equal<output<typeof Z.BrandRule>, components['schemas']['BrandRule']>, true>,
  ];
  'schema BrandRuleWrite': [
    Sub<output<typeof Z.BrandRuleWrite>, components['schemas']['BrandRuleWrite']>,
    Sub<components['schemas']['BrandRuleWrite'], output<typeof Z.BrandRuleWrite>>,
    Sub<Equal<output<typeof Z.BrandRuleWrite>, components['schemas']['BrandRuleWrite']>, true>,
  ];
  'schema KnowledgeSource': [
    Sub<output<typeof Z.KnowledgeSource>, components['schemas']['KnowledgeSource']>,
    Sub<components['schemas']['KnowledgeSource'], output<typeof Z.KnowledgeSource>>,
    Sub<Equal<output<typeof Z.KnowledgeSource>, components['schemas']['KnowledgeSource']>, true>,
  ];
  'schema KnowledgeSourceCreate': [
    Sub<output<typeof Z.KnowledgeSourceCreate>, components['schemas']['KnowledgeSourceCreate']>,
    Sub<components['schemas']['KnowledgeSourceCreate'], output<typeof Z.KnowledgeSourceCreate>>,
    Sub<
      Equal<output<typeof Z.KnowledgeSourceCreate>, components['schemas']['KnowledgeSourceCreate']>,
      true
    >,
  ];
  'schema ConnectionStatus': [
    Sub<output<typeof Z.ConnectionStatus>, components['schemas']['ConnectionStatus']>,
    Sub<components['schemas']['ConnectionStatus'], output<typeof Z.ConnectionStatus>>,
    Sub<Equal<output<typeof Z.ConnectionStatus>, components['schemas']['ConnectionStatus']>, true>,
  ];
  'schema SocialConnection': [
    Sub<output<typeof Z.SocialConnection>, components['schemas']['SocialConnection']>,
    Sub<components['schemas']['SocialConnection'], output<typeof Z.SocialConnection>>,
    Sub<Equal<output<typeof Z.SocialConnection>, components['schemas']['SocialConnection']>, true>,
  ];
  'schema OAuthStartRequest': [
    Sub<output<typeof Z.OAuthStartRequest>, components['schemas']['OAuthStartRequest']>,
    Sub<components['schemas']['OAuthStartRequest'], output<typeof Z.OAuthStartRequest>>,
    Sub<
      Equal<output<typeof Z.OAuthStartRequest>, components['schemas']['OAuthStartRequest']>,
      true
    >,
  ];
  'schema OAuthStartResponse': [
    Sub<output<typeof Z.OAuthStartResponse>, components['schemas']['OAuthStartResponse']>,
    Sub<components['schemas']['OAuthStartResponse'], output<typeof Z.OAuthStartResponse>>,
    Sub<
      Equal<output<typeof Z.OAuthStartResponse>, components['schemas']['OAuthStartResponse']>,
      true
    >,
  ];
  'schema ConnectedAccount': [
    Sub<output<typeof Z.ConnectedAccount>, components['schemas']['ConnectedAccount']>,
    Sub<components['schemas']['ConnectedAccount'], output<typeof Z.ConnectedAccount>>,
    Sub<Equal<output<typeof Z.ConnectedAccount>, components['schemas']['ConnectedAccount']>, true>,
  ];
  'schema CapabilityStatus': [
    Sub<output<typeof Z.CapabilityStatus>, components['schemas']['CapabilityStatus']>,
    Sub<components['schemas']['CapabilityStatus'], output<typeof Z.CapabilityStatus>>,
    Sub<Equal<output<typeof Z.CapabilityStatus>, components['schemas']['CapabilityStatus']>, true>,
  ];
  'schema Capability': [
    Sub<output<typeof Z.Capability>, components['schemas']['Capability']>,
    Sub<components['schemas']['Capability'], output<typeof Z.Capability>>,
    Sub<Equal<output<typeof Z.Capability>, components['schemas']['Capability']>, true>,
  ];
  'schema CapabilitySnapshot': [
    Sub<output<typeof Z.CapabilitySnapshot>, components['schemas']['CapabilitySnapshot']>,
    Sub<components['schemas']['CapabilitySnapshot'], output<typeof Z.CapabilitySnapshot>>,
    Sub<
      Equal<output<typeof Z.CapabilitySnapshot>, components['schemas']['CapabilitySnapshot']>,
      true
    >,
  ];
  'schema WebhookSubscription': [
    Sub<output<typeof Z.WebhookSubscription>, components['schemas']['WebhookSubscription']>,
    Sub<components['schemas']['WebhookSubscription'], output<typeof Z.WebhookSubscription>>,
    Sub<
      Equal<output<typeof Z.WebhookSubscription>, components['schemas']['WebhookSubscription']>,
      true
    >,
  ];
  'schema PolicyRule': [
    Sub<output<typeof Z.PolicyRule>, components['schemas']['PolicyRule']>,
    Sub<components['schemas']['PolicyRule'], output<typeof Z.PolicyRule>>,
    Sub<Equal<output<typeof Z.PolicyRule>, components['schemas']['PolicyRule']>, true>,
  ];
  'schema PolicyRuleWrite': [
    Sub<output<typeof Z.PolicyRuleWrite>, components['schemas']['PolicyRuleWrite']>,
    Sub<components['schemas']['PolicyRuleWrite'], output<typeof Z.PolicyRuleWrite>>,
    Sub<Equal<output<typeof Z.PolicyRuleWrite>, components['schemas']['PolicyRuleWrite']>, true>,
  ];
  'schema AutonomyMode': [
    Sub<output<typeof Z.AutonomyMode>, components['schemas']['AutonomyMode']>,
    Sub<components['schemas']['AutonomyMode'], output<typeof Z.AutonomyMode>>,
    Sub<Equal<output<typeof Z.AutonomyMode>, components['schemas']['AutonomyMode']>, true>,
  ];
  'schema AutonomySettings': [
    Sub<output<typeof Z.AutonomySettings>, components['schemas']['AutonomySettings']>,
    Sub<components['schemas']['AutonomySettings'], output<typeof Z.AutonomySettings>>,
    Sub<Equal<output<typeof Z.AutonomySettings>, components['schemas']['AutonomySettings']>, true>,
  ];
  'schema AutonomySettingsWrite': [
    Sub<output<typeof Z.AutonomySettingsWrite>, components['schemas']['AutonomySettingsWrite']>,
    Sub<components['schemas']['AutonomySettingsWrite'], output<typeof Z.AutonomySettingsWrite>>,
    Sub<
      Equal<output<typeof Z.AutonomySettingsWrite>, components['schemas']['AutonomySettingsWrite']>,
      true
    >,
  ];
  'schema Pause': [
    Sub<output<typeof Z.Pause>, components['schemas']['Pause']>,
    Sub<components['schemas']['Pause'], output<typeof Z.Pause>>,
    Sub<Equal<output<typeof Z.Pause>, components['schemas']['Pause']>, true>,
  ];
  'schema PauseCreate': [
    Sub<output<typeof Z.PauseCreate>, components['schemas']['PauseCreate']>,
    Sub<components['schemas']['PauseCreate'], output<typeof Z.PauseCreate>>,
    Sub<Equal<output<typeof Z.PauseCreate>, components['schemas']['PauseCreate']>, true>,
  ];
  'schema Campaign': [
    Sub<output<typeof Z.Campaign>, components['schemas']['Campaign']>,
    Sub<components['schemas']['Campaign'], output<typeof Z.Campaign>>,
    Sub<Equal<output<typeof Z.Campaign>, components['schemas']['Campaign']>, true>,
  ];
  'schema CampaignCreate': [
    Sub<output<typeof Z.CampaignCreate>, components['schemas']['CampaignCreate']>,
    Sub<components['schemas']['CampaignCreate'], output<typeof Z.CampaignCreate>>,
    Sub<Equal<output<typeof Z.CampaignCreate>, components['schemas']['CampaignCreate']>, true>,
  ];
  'schema CampaignUpdate': [
    Sub<output<typeof Z.CampaignUpdate>, components['schemas']['CampaignUpdate']>,
    Sub<components['schemas']['CampaignUpdate'], output<typeof Z.CampaignUpdate>>,
    Sub<Equal<output<typeof Z.CampaignUpdate>, components['schemas']['CampaignUpdate']>, true>,
  ];
  'schema ContentPillar': [
    Sub<output<typeof Z.ContentPillar>, components['schemas']['ContentPillar']>,
    Sub<components['schemas']['ContentPillar'], output<typeof Z.ContentPillar>>,
    Sub<Equal<output<typeof Z.ContentPillar>, components['schemas']['ContentPillar']>, true>,
  ];
  'schema ContentPillarWrite': [
    Sub<output<typeof Z.ContentPillarWrite>, components['schemas']['ContentPillarWrite']>,
    Sub<components['schemas']['ContentPillarWrite'], output<typeof Z.ContentPillarWrite>>,
    Sub<
      Equal<output<typeof Z.ContentPillarWrite>, components['schemas']['ContentPillarWrite']>,
      true
    >,
  ];
  'schema ContentStatus': [
    Sub<output<typeof Z.ContentStatus>, components['schemas']['ContentStatus']>,
    Sub<components['schemas']['ContentStatus'], output<typeof Z.ContentStatus>>,
    Sub<Equal<output<typeof Z.ContentStatus>, components['schemas']['ContentStatus']>, true>,
  ];
  'schema ContentType': [
    Sub<output<typeof Z.ContentType>, components['schemas']['ContentType']>,
    Sub<components['schemas']['ContentType'], output<typeof Z.ContentType>>,
    Sub<Equal<output<typeof Z.ContentType>, components['schemas']['ContentType']>, true>,
  ];
  'schema ContentItem': [
    Sub<output<typeof Z.ContentItem>, components['schemas']['ContentItem']>,
    Sub<components['schemas']['ContentItem'], output<typeof Z.ContentItem>>,
    Sub<Equal<output<typeof Z.ContentItem>, components['schemas']['ContentItem']>, true>,
  ];
  'schema ContentItemCreate': [
    Sub<output<typeof Z.ContentItemCreate>, components['schemas']['ContentItemCreate']>,
    Sub<components['schemas']['ContentItemCreate'], output<typeof Z.ContentItemCreate>>,
    Sub<
      Equal<output<typeof Z.ContentItemCreate>, components['schemas']['ContentItemCreate']>,
      true
    >,
  ];
  'schema ContentItemUpdate': [
    Sub<output<typeof Z.ContentItemUpdate>, components['schemas']['ContentItemUpdate']>,
    Sub<components['schemas']['ContentItemUpdate'], output<typeof Z.ContentItemUpdate>>,
    Sub<
      Equal<output<typeof Z.ContentItemUpdate>, components['schemas']['ContentItemUpdate']>,
      true
    >,
  ];
  'schema MediaRef': [
    Sub<output<typeof Z.MediaRef>, components['schemas']['MediaRef']>,
    Sub<components['schemas']['MediaRef'], output<typeof Z.MediaRef>>,
    Sub<Equal<output<typeof Z.MediaRef>, components['schemas']['MediaRef']>, true>,
  ];
  'schema ContentVersionCreate': [
    Sub<output<typeof Z.ContentVersionCreate>, components['schemas']['ContentVersionCreate']>,
    Sub<components['schemas']['ContentVersionCreate'], output<typeof Z.ContentVersionCreate>>,
    Sub<
      Equal<output<typeof Z.ContentVersionCreate>, components['schemas']['ContentVersionCreate']>,
      true
    >,
  ];
  'schema ContentVersion': [
    Sub<output<typeof Z.ContentVersion>, components['schemas']['ContentVersion']>,
    Sub<components['schemas']['ContentVersion'], output<typeof Z.ContentVersion>>,
    Sub<Equal<output<typeof Z.ContentVersion>, components['schemas']['ContentVersion']>, true>,
  ];
  'schema Provenance': [
    Sub<output<typeof Z.Provenance>, components['schemas']['Provenance']>,
    Sub<components['schemas']['Provenance'], output<typeof Z.Provenance>>,
    Sub<Equal<output<typeof Z.Provenance>, components['schemas']['Provenance']>, true>,
  ];
  'schema AssetStatus': [
    Sub<output<typeof Z.AssetStatus>, components['schemas']['AssetStatus']>,
    Sub<components['schemas']['AssetStatus'], output<typeof Z.AssetStatus>>,
    Sub<Equal<output<typeof Z.AssetStatus>, components['schemas']['AssetStatus']>, true>,
  ];
  'schema Asset': [
    Sub<output<typeof Z.Asset>, components['schemas']['Asset']>,
    Sub<components['schemas']['Asset'], output<typeof Z.Asset>>,
    Sub<Equal<output<typeof Z.Asset>, components['schemas']['Asset']>, true>,
  ];
  'schema AssetUploadCreate': [
    Sub<output<typeof Z.AssetUploadCreate>, components['schemas']['AssetUploadCreate']>,
    Sub<components['schemas']['AssetUploadCreate'], output<typeof Z.AssetUploadCreate>>,
    Sub<
      Equal<output<typeof Z.AssetUploadCreate>, components['schemas']['AssetUploadCreate']>,
      true
    >,
  ];
  'schema AssetUploadGrant': [
    Sub<output<typeof Z.AssetUploadGrant>, components['schemas']['AssetUploadGrant']>,
    Sub<components['schemas']['AssetUploadGrant'], output<typeof Z.AssetUploadGrant>>,
    Sub<Equal<output<typeof Z.AssetUploadGrant>, components['schemas']['AssetUploadGrant']>, true>,
  ];
  'schema AssetUpdate': [
    Sub<output<typeof Z.AssetUpdate>, components['schemas']['AssetUpdate']>,
    Sub<components['schemas']['AssetUpdate'], output<typeof Z.AssetUpdate>>,
    Sub<Equal<output<typeof Z.AssetUpdate>, components['schemas']['AssetUpdate']>, true>,
  ];
  'schema ApprovalStatus': [
    Sub<output<typeof Z.ApprovalStatus>, components['schemas']['ApprovalStatus']>,
    Sub<components['schemas']['ApprovalStatus'], output<typeof Z.ApprovalStatus>>,
    Sub<Equal<output<typeof Z.ApprovalStatus>, components['schemas']['ApprovalStatus']>, true>,
  ];
  'schema ApprovalRequest': [
    Sub<output<typeof Z.ApprovalRequest>, components['schemas']['ApprovalRequest']>,
    Sub<components['schemas']['ApprovalRequest'], output<typeof Z.ApprovalRequest>>,
    Sub<Equal<output<typeof Z.ApprovalRequest>, components['schemas']['ApprovalRequest']>, true>,
  ];
  'schema ApprovalRequestCreate': [
    Sub<output<typeof Z.ApprovalRequestCreate>, components['schemas']['ApprovalRequestCreate']>,
    Sub<components['schemas']['ApprovalRequestCreate'], output<typeof Z.ApprovalRequestCreate>>,
    Sub<
      Equal<output<typeof Z.ApprovalRequestCreate>, components['schemas']['ApprovalRequestCreate']>,
      true
    >,
  ];
  'schema ApprovalDecision': [
    Sub<output<typeof Z.ApprovalDecision>, components['schemas']['ApprovalDecision']>,
    Sub<components['schemas']['ApprovalDecision'], output<typeof Z.ApprovalDecision>>,
    Sub<Equal<output<typeof Z.ApprovalDecision>, components['schemas']['ApprovalDecision']>, true>,
  ];
  'schema ApprovalEvent': [
    Sub<output<typeof Z.ApprovalEvent>, components['schemas']['ApprovalEvent']>,
    Sub<components['schemas']['ApprovalEvent'], output<typeof Z.ApprovalEvent>>,
    Sub<Equal<output<typeof Z.ApprovalEvent>, components['schemas']['ApprovalEvent']>, true>,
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
    Sub<
      Equal<
        output<typeof Z.ExternalApprovalLinkCreate>,
        components['schemas']['ExternalApprovalLinkCreate']
      >,
      true
    >,
  ];
  'schema ExternalApprovalLink': [
    Sub<output<typeof Z.ExternalApprovalLink>, components['schemas']['ExternalApprovalLink']>,
    Sub<components['schemas']['ExternalApprovalLink'], output<typeof Z.ExternalApprovalLink>>,
    Sub<
      Equal<output<typeof Z.ExternalApprovalLink>, components['schemas']['ExternalApprovalLink']>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.ExternalApprovalLinkIssued>,
        components['schemas']['ExternalApprovalLinkIssued']
      >,
      true
    >,
  ];
  'schema ExternalApproval': [
    Sub<output<typeof Z.ExternalApproval>, components['schemas']['ExternalApproval']>,
    Sub<components['schemas']['ExternalApproval'], output<typeof Z.ExternalApproval>>,
    Sub<Equal<output<typeof Z.ExternalApproval>, components['schemas']['ExternalApproval']>, true>,
  ];
  'schema ExternalDecision': [
    Sub<output<typeof Z.ExternalDecision>, components['schemas']['ExternalDecision']>,
    Sub<components['schemas']['ExternalDecision'], output<typeof Z.ExternalDecision>>,
    Sub<Equal<output<typeof Z.ExternalDecision>, components['schemas']['ExternalDecision']>, true>,
  ];
  'schema ExternalDecisionResult': [
    Sub<output<typeof Z.ExternalDecisionResult>, components['schemas']['ExternalDecisionResult']>,
    Sub<components['schemas']['ExternalDecisionResult'], output<typeof Z.ExternalDecisionResult>>,
    Sub<
      Equal<
        output<typeof Z.ExternalDecisionResult>,
        components['schemas']['ExternalDecisionResult']
      >,
      true
    >,
  ];
  'schema PublishFormat': [
    Sub<output<typeof Z.PublishFormat>, components['schemas']['PublishFormat']>,
    Sub<components['schemas']['PublishFormat'], output<typeof Z.PublishFormat>>,
    Sub<Equal<output<typeof Z.PublishFormat>, components['schemas']['PublishFormat']>, true>,
  ];
  'schema PublishTargetRequest': [
    Sub<output<typeof Z.PublishTargetRequest>, components['schemas']['PublishTargetRequest']>,
    Sub<components['schemas']['PublishTargetRequest'], output<typeof Z.PublishTargetRequest>>,
    Sub<
      Equal<output<typeof Z.PublishTargetRequest>, components['schemas']['PublishTargetRequest']>,
      true
    >,
  ];
  'schema PublishRequestCreate': [
    Sub<output<typeof Z.PublishRequestCreate>, components['schemas']['PublishRequestCreate']>,
    Sub<components['schemas']['PublishRequestCreate'], output<typeof Z.PublishRequestCreate>>,
    Sub<
      Equal<output<typeof Z.PublishRequestCreate>, components['schemas']['PublishRequestCreate']>,
      true
    >,
  ];
  'schema PublishRequestAccepted': [
    Sub<output<typeof Z.PublishRequestAccepted>, components['schemas']['PublishRequestAccepted']>,
    Sub<components['schemas']['PublishRequestAccepted'], output<typeof Z.PublishRequestAccepted>>,
    Sub<
      Equal<
        output<typeof Z.PublishRequestAccepted>,
        components['schemas']['PublishRequestAccepted']
      >,
      true
    >,
  ];
  'schema PublishJobState': [
    Sub<output<typeof Z.PublishJobState>, components['schemas']['PublishJobState']>,
    Sub<components['schemas']['PublishJobState'], output<typeof Z.PublishJobState>>,
    Sub<Equal<output<typeof Z.PublishJobState>, components['schemas']['PublishJobState']>, true>,
  ];
  'schema PublishJob': [
    Sub<output<typeof Z.PublishJob>, components['schemas']['PublishJob']>,
    Sub<components['schemas']['PublishJob'], output<typeof Z.PublishJob>>,
    Sub<Equal<output<typeof Z.PublishJob>, components['schemas']['PublishJob']>, true>,
  ];
  'schema PublishAttempt': [
    Sub<output<typeof Z.PublishAttempt>, components['schemas']['PublishAttempt']>,
    Sub<components['schemas']['PublishAttempt'], output<typeof Z.PublishAttempt>>,
    Sub<Equal<output<typeof Z.PublishAttempt>, components['schemas']['PublishAttempt']>, true>,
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
    Sub<
      Equal<
        output<typeof Z.UnknownOutcomeResolution>,
        components['schemas']['UnknownOutcomeResolution']
      >,
      true
    >,
  ];
  'schema PlatformPost': [
    Sub<output<typeof Z.PlatformPost>, components['schemas']['PlatformPost']>,
    Sub<components['schemas']['PlatformPost'], output<typeof Z.PlatformPost>>,
    Sub<Equal<output<typeof Z.PlatformPost>, components['schemas']['PlatformPost']>, true>,
  ];
  'schema PostMetricsRow': [
    Sub<output<typeof Z.PostMetricsRow>, components['schemas']['PostMetricsRow']>,
    Sub<components['schemas']['PostMetricsRow'], output<typeof Z.PostMetricsRow>>,
    Sub<Equal<output<typeof Z.PostMetricsRow>, components['schemas']['PostMetricsRow']>, true>,
  ];
  'schema AssistedTaskState': [
    Sub<output<typeof Z.AssistedTaskState>, components['schemas']['AssistedTaskState']>,
    Sub<components['schemas']['AssistedTaskState'], output<typeof Z.AssistedTaskState>>,
    Sub<
      Equal<output<typeof Z.AssistedTaskState>, components['schemas']['AssistedTaskState']>,
      true
    >,
  ];
  'schema AssistedTask': [
    Sub<output<typeof Z.AssistedTask>, components['schemas']['AssistedTask']>,
    Sub<components['schemas']['AssistedTask'], output<typeof Z.AssistedTask>>,
    Sub<Equal<output<typeof Z.AssistedTask>, components['schemas']['AssistedTask']>, true>,
  ];
  'schema PublishKit': [
    Sub<output<typeof Z.PublishKit>, components['schemas']['PublishKit']>,
    Sub<components['schemas']['PublishKit'], output<typeof Z.PublishKit>>,
    Sub<Equal<output<typeof Z.PublishKit>, components['schemas']['PublishKit']>, true>,
  ];
  'schema AssistedTaskComplete': [
    Sub<output<typeof Z.AssistedTaskComplete>, components['schemas']['AssistedTaskComplete']>,
    Sub<components['schemas']['AssistedTaskComplete'], output<typeof Z.AssistedTaskComplete>>,
    Sub<
      Equal<output<typeof Z.AssistedTaskComplete>, components['schemas']['AssistedTaskComplete']>,
      true
    >,
  ];
  'schema CalendarEntry': [
    Sub<output<typeof Z.CalendarEntry>, components['schemas']['CalendarEntry']>,
    Sub<components['schemas']['CalendarEntry'], output<typeof Z.CalendarEntry>>,
    Sub<Equal<output<typeof Z.CalendarEntry>, components['schemas']['CalendarEntry']>, true>,
  ];
  'schema AuditEvent': [
    Sub<output<typeof Z.AuditEvent>, components['schemas']['AuditEvent']>,
    Sub<components['schemas']['AuditEvent'], output<typeof Z.AuditEvent>>,
    Sub<Equal<output<typeof Z.AuditEvent>, components['schemas']['AuditEvent']>, true>,
  ];
  'schema AuditEventDetail': [
    Sub<output<typeof Z.AuditEventDetail>, components['schemas']['AuditEventDetail']>,
    Sub<components['schemas']['AuditEventDetail'], output<typeof Z.AuditEventDetail>>,
    Sub<Equal<output<typeof Z.AuditEventDetail>, components['schemas']['AuditEventDetail']>, true>,
  ];
  'schema DataRequestCreate': [
    Sub<output<typeof Z.DataRequestCreate>, components['schemas']['DataRequestCreate']>,
    Sub<components['schemas']['DataRequestCreate'], output<typeof Z.DataRequestCreate>>,
    Sub<
      Equal<output<typeof Z.DataRequestCreate>, components['schemas']['DataRequestCreate']>,
      true
    >,
  ];
  'schema DataRequest': [
    Sub<output<typeof Z.DataRequest>, components['schemas']['DataRequest']>,
    Sub<components['schemas']['DataRequest'], output<typeof Z.DataRequest>>,
    Sub<Equal<output<typeof Z.DataRequest>, components['schemas']['DataRequest']>, true>,
  ];
  'getHealth response 200': [
    Sub<output<typeof Z.GetHealthResponse>, JsonBody<operations['getHealth']['responses'][200]>>,
    Sub<JsonBody<operations['getHealth']['responses'][200]>, output<typeof Z.GetHealthResponse>>,
    Sub<
      Equal<
        output<typeof Z.GetHealthResponse>,
        JsonBody<operations['getHealth']['responses'][200]>
      >,
      true
    >,
  ];
  'startOtp body': [
    Sub<output<typeof Z.StartOtpBody>, JsonBody<operations['startOtp']['requestBody']>>,
    Sub<JsonBody<operations['startOtp']['requestBody']>, output<typeof Z.StartOtpBody>>,
    Sub<
      Equal<output<typeof Z.StartOtpBody>, JsonBody<operations['startOtp']['requestBody']>>,
      true
    >,
  ];
  'verifyOtp body': [
    Sub<output<typeof Z.VerifyOtpBody>, JsonBody<operations['verifyOtp']['requestBody']>>,
    Sub<JsonBody<operations['verifyOtp']['requestBody']>, output<typeof Z.VerifyOtpBody>>,
    Sub<
      Equal<output<typeof Z.VerifyOtpBody>, JsonBody<operations['verifyOtp']['requestBody']>>,
      true
    >,
  ];
  'verifyOtp response 200': [
    Sub<output<typeof Z.VerifyOtpResponse>, JsonBody<operations['verifyOtp']['responses'][200]>>,
    Sub<JsonBody<operations['verifyOtp']['responses'][200]>, output<typeof Z.VerifyOtpResponse>>,
    Sub<
      Equal<
        output<typeof Z.VerifyOtpResponse>,
        JsonBody<operations['verifyOtp']['responses'][200]>
      >,
      true
    >,
  ];
  'getSession response 200': [
    Sub<output<typeof Z.GetSessionResponse>, JsonBody<operations['getSession']['responses'][200]>>,
    Sub<JsonBody<operations['getSession']['responses'][200]>, output<typeof Z.GetSessionResponse>>,
    Sub<
      Equal<
        output<typeof Z.GetSessionResponse>,
        JsonBody<operations['getSession']['responses'][200]>
      >,
      true
    >,
  ];
  'signOut header': [
    Sub<output<typeof Z.SignOutHeader>, NonNullable<operations['signOut']['parameters']['header']>>,
    Sub<NonNullable<operations['signOut']['parameters']['header']>, output<typeof Z.SignOutHeader>>,
    Sub<
      Equal<
        output<typeof Z.SignOutHeader>,
        NonNullable<operations['signOut']['parameters']['header']>
      >,
      true
    >,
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListSessionsQueryParams>, 'limit'>,
        NonNullable<operations['listSessions']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListSessionsResponse>,
        JsonBody<operations['listSessions']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeSessionParams>,
        NonNullable<operations['revokeSession']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeSessionHeader>,
        NonNullable<operations['revokeSession']['parameters']['header']>
      >,
      true
    >,
  ];
  'getMe response 200': [
    Sub<output<typeof Z.GetMeResponse>, JsonBody<operations['getMe']['responses'][200]>>,
    Sub<JsonBody<operations['getMe']['responses'][200]>, output<typeof Z.GetMeResponse>>,
    Sub<
      Equal<output<typeof Z.GetMeResponse>, JsonBody<operations['getMe']['responses'][200]>>,
      true
    >,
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListMembershipsQueryParams>, 'limit'>,
        NonNullable<operations['listMemberships']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListMembershipsResponse>,
        JsonBody<operations['listMemberships']['responses'][200]>
      >,
      true
    >,
  ];
  'getTenant response 200': [
    Sub<output<typeof Z.GetTenantResponse>, JsonBody<operations['getTenant']['responses'][200]>>,
    Sub<JsonBody<operations['getTenant']['responses'][200]>, output<typeof Z.GetTenantResponse>>,
    Sub<
      Equal<
        output<typeof Z.GetTenantResponse>,
        JsonBody<operations['getTenant']['responses'][200]>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.UpdateTenantHeader>,
        NonNullable<operations['updateTenant']['parameters']['header']>
      >,
      true
    >,
  ];
  'updateTenant body': [
    Sub<output<typeof Z.UpdateTenantBody>, JsonBody<operations['updateTenant']['requestBody']>>,
    Sub<JsonBody<operations['updateTenant']['requestBody']>, output<typeof Z.UpdateTenantBody>>,
    Sub<
      Equal<output<typeof Z.UpdateTenantBody>, JsonBody<operations['updateTenant']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.UpdateTenantResponse>,
        JsonBody<operations['updateTenant']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetEntitlementsResponse>,
        JsonBody<operations['getEntitlements']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetUsageQueryParams>,
        NonNullable<operations['getUsage']['parameters']['query']>
      >,
      true
    >,
  ];
  'getUsage response 200': [
    Sub<output<typeof Z.GetUsageResponse>, JsonBody<operations['getUsage']['responses'][200]>>,
    Sub<JsonBody<operations['getUsage']['responses'][200]>, output<typeof Z.GetUsageResponse>>,
    Sub<
      Equal<output<typeof Z.GetUsageResponse>, JsonBody<operations['getUsage']['responses'][200]>>,
      true
    >,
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListUsageLedgerQueryParams>, 'limit'>,
        NonNullable<operations['listUsageLedger']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListUsageLedgerResponse>,
        JsonBody<operations['listUsageLedger']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListWorkspacesQueryParams>, 'limit'>,
        NonNullable<operations['listWorkspaces']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListWorkspacesResponse>,
        JsonBody<operations['listWorkspaces']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateWorkspaceHeader>,
        NonNullable<operations['createWorkspace']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateWorkspaceBody>,
        JsonBody<operations['createWorkspace']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateWorkspaceResponse>,
        JsonBody<operations['createWorkspace']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetWorkspaceParams>,
        NonNullable<operations['getWorkspace']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetWorkspaceResponse>,
        JsonBody<operations['getWorkspace']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateWorkspaceParams>,
        NonNullable<operations['updateWorkspace']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateWorkspaceHeader>,
        NonNullable<operations['updateWorkspace']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateWorkspaceBody>,
        JsonBody<operations['updateWorkspace']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateWorkspaceResponse>,
        JsonBody<operations['updateWorkspace']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListMembersParams>,
        NonNullable<operations['listMembers']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListMembersQueryParams>, 'limit'>,
        NonNullable<operations['listMembers']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListMembersResponse>,
        JsonBody<operations['listMembers']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RemoveMemberParams>,
        NonNullable<operations['removeMember']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RemoveMemberHeader>,
        NonNullable<operations['removeMember']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ChangeMemberRoleParams>,
        NonNullable<operations['changeMemberRole']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ChangeMemberRoleHeader>,
        NonNullable<operations['changeMemberRole']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ChangeMemberRoleBody>,
        JsonBody<operations['changeMemberRole']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ChangeMemberRoleResponse>,
        JsonBody<operations['changeMemberRole']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListInvitationsParams>,
        NonNullable<operations['listInvitations']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListInvitationsQueryParams>, 'limit'>,
        NonNullable<operations['listInvitations']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListInvitationsResponse>,
        JsonBody<operations['listInvitations']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateInvitationParams>,
        NonNullable<operations['createInvitation']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateInvitationHeader>,
        NonNullable<operations['createInvitation']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateInvitationBody>,
        JsonBody<operations['createInvitation']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateInvitationResponse>,
        JsonBody<operations['createInvitation']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeInvitationParams>,
        NonNullable<operations['revokeInvitation']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeInvitationHeader>,
        NonNullable<operations['revokeInvitation']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.AcceptInvitationHeader>,
        NonNullable<operations['acceptInvitation']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.AcceptInvitationBody>,
        JsonBody<operations['acceptInvitation']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.AcceptInvitationResponse>,
        JsonBody<operations['acceptInvitation']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandsParams>,
        NonNullable<operations['listBrands']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListBrandsQueryParams>, 'limit'>,
        NonNullable<operations['listBrands']['parameters']['query']>
      >,
      true
    >,
  ];
  'listBrands response 200': [
    Sub<output<typeof Z.ListBrandsResponse>, JsonBody<operations['listBrands']['responses'][200]>>,
    Sub<JsonBody<operations['listBrands']['responses'][200]>, output<typeof Z.ListBrandsResponse>>,
    Sub<
      Equal<
        output<typeof Z.ListBrandsResponse>,
        JsonBody<operations['listBrands']['responses'][200]>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandParams>,
        NonNullable<operations['createBrand']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandHeader>,
        NonNullable<operations['createBrand']['parameters']['header']>
      >,
      true
    >,
  ];
  'createBrand body': [
    Sub<output<typeof Z.CreateBrandBody>, JsonBody<operations['createBrand']['requestBody']>>,
    Sub<JsonBody<operations['createBrand']['requestBody']>, output<typeof Z.CreateBrandBody>>,
    Sub<
      Equal<output<typeof Z.CreateBrandBody>, JsonBody<operations['createBrand']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandResponse>,
        JsonBody<operations['createBrand']['responses'][201]>
      >,
      true
    >,
  ];
  'getBrand path': [
    Sub<output<typeof Z.GetBrandParams>, NonNullable<operations['getBrand']['parameters']['path']>>,
    Sub<NonNullable<operations['getBrand']['parameters']['path']>, output<typeof Z.GetBrandParams>>,
    Sub<
      Equal<
        output<typeof Z.GetBrandParams>,
        NonNullable<operations['getBrand']['parameters']['path']>
      >,
      true
    >,
  ];
  'getBrand response 200': [
    Sub<output<typeof Z.GetBrandResponse>, JsonBody<operations['getBrand']['responses'][200]>>,
    Sub<JsonBody<operations['getBrand']['responses'][200]>, output<typeof Z.GetBrandResponse>>,
    Sub<
      Equal<output<typeof Z.GetBrandResponse>, JsonBody<operations['getBrand']['responses'][200]>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.UpdateBrandParams>,
        NonNullable<operations['updateBrand']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateBrandHeader>,
        NonNullable<operations['updateBrand']['parameters']['header']>
      >,
      true
    >,
  ];
  'updateBrand body': [
    Sub<output<typeof Z.UpdateBrandBody>, JsonBody<operations['updateBrand']['requestBody']>>,
    Sub<JsonBody<operations['updateBrand']['requestBody']>, output<typeof Z.UpdateBrandBody>>,
    Sub<
      Equal<output<typeof Z.UpdateBrandBody>, JsonBody<operations['updateBrand']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.UpdateBrandResponse>,
        JsonBody<operations['updateBrand']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetCurrentBrandProfileParams>,
        NonNullable<operations['getCurrentBrandProfile']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetCurrentBrandProfileResponse>,
        JsonBody<operations['getCurrentBrandProfile']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandProfileVersionsParams>,
        NonNullable<operations['listBrandProfileVersions']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListBrandProfileVersionsQueryParams>, 'limit'>,
        NonNullable<operations['listBrandProfileVersions']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandProfileVersionsResponse>,
        JsonBody<operations['listBrandProfileVersions']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandProfileVersionParams>,
        NonNullable<operations['createBrandProfileVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandProfileVersionHeader>,
        NonNullable<operations['createBrandProfileVersion']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandProfileVersionBody>,
        JsonBody<operations['createBrandProfileVersion']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateBrandProfileVersionResponse>,
        JsonBody<operations['createBrandProfileVersion']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetBrandProfileVersionParams>,
        NonNullable<operations['getBrandProfileVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetBrandProfileVersionResponse>,
        JsonBody<operations['getBrandProfileVersion']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RestoreBrandProfileVersionParams>,
        NonNullable<operations['restoreBrandProfileVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RestoreBrandProfileVersionHeader>,
        NonNullable<operations['restoreBrandProfileVersion']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RestoreBrandProfileVersionResponse>,
        JsonBody<operations['restoreBrandProfileVersion']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandRulesParams>,
        NonNullable<operations['listBrandRules']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListBrandRulesQueryParams>, 'limit'>,
        NonNullable<operations['listBrandRules']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandRulesResponse>,
        JsonBody<operations['listBrandRules']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.PutBrandRuleParams>,
        NonNullable<operations['putBrandRule']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.PutBrandRuleHeader>,
        NonNullable<operations['putBrandRule']['parameters']['header']>
      >,
      true
    >,
  ];
  'putBrandRule body': [
    Sub<output<typeof Z.PutBrandRuleBody>, JsonBody<operations['putBrandRule']['requestBody']>>,
    Sub<JsonBody<operations['putBrandRule']['requestBody']>, output<typeof Z.PutBrandRuleBody>>,
    Sub<
      Equal<output<typeof Z.PutBrandRuleBody>, JsonBody<operations['putBrandRule']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.PutBrandRuleResponse>,
        JsonBody<operations['putBrandRule']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandRuleVersionsParams>,
        NonNullable<operations['listBrandRuleVersions']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListBrandRuleVersionsQueryParams>, 'limit'>,
        NonNullable<operations['listBrandRuleVersions']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListBrandRuleVersionsResponse>,
        JsonBody<operations['listBrandRuleVersions']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListKnowledgeSourcesParams>,
        NonNullable<operations['listKnowledgeSources']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListKnowledgeSourcesQueryParams>, 'limit'>,
        NonNullable<operations['listKnowledgeSources']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListKnowledgeSourcesResponse>,
        JsonBody<operations['listKnowledgeSources']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateKnowledgeSourceParams>,
        NonNullable<operations['createKnowledgeSource']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateKnowledgeSourceHeader>,
        NonNullable<operations['createKnowledgeSource']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateKnowledgeSourceBody>,
        JsonBody<operations['createKnowledgeSource']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateKnowledgeSourceResponse>,
        JsonBody<operations['createKnowledgeSource']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetKnowledgeSourceParams>,
        NonNullable<operations['getKnowledgeSource']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetKnowledgeSourceResponse>,
        JsonBody<operations['getKnowledgeSource']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteKnowledgeSourceParams>,
        NonNullable<operations['deleteKnowledgeSource']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteKnowledgeSourceQueryParams>,
        NonNullable<operations['deleteKnowledgeSource']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteKnowledgeSourceHeader>,
        NonNullable<operations['deleteKnowledgeSource']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteKnowledgeSourceResponse>,
        JsonBody<operations['deleteKnowledgeSource']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReingestKnowledgeSourceParams>,
        NonNullable<operations['reingestKnowledgeSource']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReingestKnowledgeSourceHeader>,
        NonNullable<operations['reingestKnowledgeSource']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReingestKnowledgeSourceResponse>,
        JsonBody<operations['reingestKnowledgeSource']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListSocialConnectionsParams>,
        NonNullable<operations['listSocialConnections']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListSocialConnectionsQueryParams>, 'limit'>,
        NonNullable<operations['listSocialConnections']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListSocialConnectionsResponse>,
        JsonBody<operations['listSocialConnections']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.StartOAuthConnectionParams>,
        NonNullable<operations['startOAuthConnection']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.StartOAuthConnectionHeader>,
        NonNullable<operations['startOAuthConnection']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.StartOAuthConnectionBody>,
        JsonBody<operations['startOAuthConnection']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.StartOAuthConnectionResponse>,
        JsonBody<operations['startOAuthConnection']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.OauthCallbackQueryParams>,
        NonNullable<operations['oauthCallback']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetSocialConnectionParams>,
        NonNullable<operations['getSocialConnection']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetSocialConnectionResponse>,
        JsonBody<operations['getSocialConnection']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReauthorizeConnectionParams>,
        NonNullable<operations['reauthorizeConnection']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReauthorizeConnectionHeader>,
        NonNullable<operations['reauthorizeConnection']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReauthorizeConnectionResponse>,
        JsonBody<operations['reauthorizeConnection']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DisconnectConnectionParams>,
        NonNullable<operations['disconnectConnection']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DisconnectConnectionHeader>,
        NonNullable<operations['disconnectConnection']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DisconnectConnectionResponse>,
        JsonBody<operations['disconnectConnection']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListWebhookSubscriptionsParams>,
        NonNullable<operations['listWebhookSubscriptions']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListWebhookSubscriptionsResponse>,
        JsonBody<operations['listWebhookSubscriptions']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResubscribeWebhooksParams>,
        NonNullable<operations['resubscribeWebhooks']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResubscribeWebhooksHeader>,
        NonNullable<operations['resubscribeWebhooks']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResubscribeWebhooksResponse>,
        JsonBody<operations['resubscribeWebhooks']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListConnectedAccountsParams>,
        NonNullable<operations['listConnectedAccounts']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListConnectedAccountsQueryParams>, 'limit'>,
        NonNullable<operations['listConnectedAccounts']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListConnectedAccountsResponse>,
        JsonBody<operations['listConnectedAccounts']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetConnectedAccountParams>,
        NonNullable<operations['getConnectedAccount']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetConnectedAccountResponse>,
        JsonBody<operations['getConnectedAccount']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListCapabilitySnapshotsParams>,
        NonNullable<operations['listCapabilitySnapshots']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListCapabilitySnapshotsQueryParams>, 'latest' | 'limit'>,
        NonNullable<operations['listCapabilitySnapshots']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListCapabilitySnapshotsResponse>,
        JsonBody<operations['listCapabilitySnapshots']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ProbeCapabilitiesParams>,
        NonNullable<operations['probeCapabilities']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ProbeCapabilitiesHeader>,
        NonNullable<operations['probeCapabilities']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ProbeCapabilitiesResponse>,
        JsonBody<operations['probeCapabilities']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPolicyRulesParams>,
        NonNullable<operations['listPolicyRules']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListPolicyRulesQueryParams>, 'limit'>,
        NonNullable<operations['listPolicyRules']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPolicyRulesResponse>,
        JsonBody<operations['listPolicyRules']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePolicyRuleVersionParams>,
        NonNullable<operations['createPolicyRuleVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePolicyRuleVersionHeader>,
        NonNullable<operations['createPolicyRuleVersion']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePolicyRuleVersionBody>,
        JsonBody<operations['createPolicyRuleVersion']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePolicyRuleVersionResponse>,
        JsonBody<operations['createPolicyRuleVersion']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetAutonomySettingsParams>,
        NonNullable<operations['getAutonomySettings']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetAutonomySettingsResponse>,
        JsonBody<operations['getAutonomySettings']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListAutonomySettingsVersionsParams>,
        NonNullable<operations['listAutonomySettingsVersions']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListAutonomySettingsVersionsQueryParams>, 'limit'>,
        NonNullable<operations['listAutonomySettingsVersions']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListAutonomySettingsVersionsResponse>,
        JsonBody<operations['listAutonomySettingsVersions']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAutonomySettingsVersionParams>,
        NonNullable<operations['createAutonomySettingsVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAutonomySettingsVersionHeader>,
        NonNullable<operations['createAutonomySettingsVersion']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAutonomySettingsVersionBody>,
        JsonBody<operations['createAutonomySettingsVersion']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAutonomySettingsVersionResponse>,
        JsonBody<operations['createAutonomySettingsVersion']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListPausesQueryParams>, 'active' | 'limit'>,
        NonNullable<operations['listPauses']['parameters']['query']>
      >,
      true
    >,
  ];
  'listPauses response 200': [
    Sub<output<typeof Z.ListPausesResponse>, JsonBody<operations['listPauses']['responses'][200]>>,
    Sub<JsonBody<operations['listPauses']['responses'][200]>, output<typeof Z.ListPausesResponse>>,
    Sub<
      Equal<
        output<typeof Z.ListPausesResponse>,
        JsonBody<operations['listPauses']['responses'][200]>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.CreatePauseHeader>,
        NonNullable<operations['createPause']['parameters']['header']>
      >,
      true
    >,
  ];
  'createPause body': [
    Sub<output<typeof Z.CreatePauseBody>, JsonBody<operations['createPause']['requestBody']>>,
    Sub<JsonBody<operations['createPause']['requestBody']>, output<typeof Z.CreatePauseBody>>,
    Sub<
      Equal<output<typeof Z.CreatePauseBody>, JsonBody<operations['createPause']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.CreatePauseResponse>,
        JsonBody<operations['createPause']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResumePauseParams>,
        NonNullable<operations['resumePause']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResumePauseHeader>,
        NonNullable<operations['resumePause']['parameters']['header']>
      >,
      true
    >,
  ];
  'resumePause body': [
    Sub<output<typeof Z.ResumePauseBody>, JsonBody<operations['resumePause']['requestBody']>>,
    Sub<JsonBody<operations['resumePause']['requestBody']>, output<typeof Z.ResumePauseBody>>,
    Sub<
      Equal<output<typeof Z.ResumePauseBody>, JsonBody<operations['resumePause']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.ResumePauseResponse>,
        JsonBody<operations['resumePause']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListCampaignsParams>,
        NonNullable<operations['listCampaigns']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListCampaignsQueryParams>, 'limit'>,
        NonNullable<operations['listCampaigns']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListCampaignsResponse>,
        JsonBody<operations['listCampaigns']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateCampaignParams>,
        NonNullable<operations['createCampaign']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateCampaignHeader>,
        NonNullable<operations['createCampaign']['parameters']['header']>
      >,
      true
    >,
  ];
  'createCampaign body': [
    Sub<output<typeof Z.CreateCampaignBody>, JsonBody<operations['createCampaign']['requestBody']>>,
    Sub<JsonBody<operations['createCampaign']['requestBody']>, output<typeof Z.CreateCampaignBody>>,
    Sub<
      Equal<
        output<typeof Z.CreateCampaignBody>,
        JsonBody<operations['createCampaign']['requestBody']>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.CreateCampaignResponse>,
        JsonBody<operations['createCampaign']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetCampaignParams>,
        NonNullable<operations['getCampaign']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetCampaignResponse>,
        JsonBody<operations['getCampaign']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateCampaignParams>,
        NonNullable<operations['updateCampaign']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateCampaignHeader>,
        NonNullable<operations['updateCampaign']['parameters']['header']>
      >,
      true
    >,
  ];
  'updateCampaign body': [
    Sub<output<typeof Z.UpdateCampaignBody>, JsonBody<operations['updateCampaign']['requestBody']>>,
    Sub<JsonBody<operations['updateCampaign']['requestBody']>, output<typeof Z.UpdateCampaignBody>>,
    Sub<
      Equal<
        output<typeof Z.UpdateCampaignBody>,
        JsonBody<operations['updateCampaign']['requestBody']>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.UpdateCampaignResponse>,
        JsonBody<operations['updateCampaign']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListContentPillarsParams>,
        NonNullable<operations['listContentPillars']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListContentPillarsQueryParams>, 'limit'>,
        NonNullable<operations['listContentPillars']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListContentPillarsResponse>,
        JsonBody<operations['listContentPillars']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentPillarParams>,
        NonNullable<operations['createContentPillar']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentPillarHeader>,
        NonNullable<operations['createContentPillar']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentPillarBody>,
        JsonBody<operations['createContentPillar']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentPillarResponse>,
        JsonBody<operations['createContentPillar']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentPillarParams>,
        NonNullable<operations['updateContentPillar']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentPillarHeader>,
        NonNullable<operations['updateContentPillar']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentPillarBody>,
        JsonBody<operations['updateContentPillar']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentPillarResponse>,
        JsonBody<operations['updateContentPillar']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListContentItemsParams>,
        NonNullable<operations['listContentItems']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListContentItemsQueryParams>, 'limit'>,
        NonNullable<operations['listContentItems']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListContentItemsResponse>,
        JsonBody<operations['listContentItems']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentItemParams>,
        NonNullable<operations['createContentItem']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentItemHeader>,
        NonNullable<operations['createContentItem']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentItemBody>,
        JsonBody<operations['createContentItem']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentItemResponse>,
        JsonBody<operations['createContentItem']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetContentItemParams>,
        NonNullable<operations['getContentItem']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetContentItemResponse>,
        JsonBody<operations['getContentItem']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentItemParams>,
        NonNullable<operations['updateContentItem']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentItemHeader>,
        NonNullable<operations['updateContentItem']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentItemBody>,
        JsonBody<operations['updateContentItem']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateContentItemResponse>,
        JsonBody<operations['updateContentItem']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListContentVersionsParams>,
        NonNullable<operations['listContentVersions']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListContentVersionsQueryParams>, 'limit'>,
        NonNullable<operations['listContentVersions']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListContentVersionsResponse>,
        JsonBody<operations['listContentVersions']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentVersionParams>,
        NonNullable<operations['createContentVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentVersionHeader>,
        NonNullable<operations['createContentVersion']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentVersionBody>,
        JsonBody<operations['createContentVersion']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateContentVersionResponse>,
        JsonBody<operations['createContentVersion']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetContentVersionParams>,
        NonNullable<operations['getContentVersion']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetContentVersionResponse>,
        JsonBody<operations['getContentVersion']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListAssetsParams>,
        NonNullable<operations['listAssets']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListAssetsQueryParams>, 'limit'>,
        NonNullable<operations['listAssets']['parameters']['query']>
      >,
      true
    >,
  ];
  'listAssets response 200': [
    Sub<output<typeof Z.ListAssetsResponse>, JsonBody<operations['listAssets']['responses'][200]>>,
    Sub<JsonBody<operations['listAssets']['responses'][200]>, output<typeof Z.ListAssetsResponse>>,
    Sub<
      Equal<
        output<typeof Z.ListAssetsResponse>,
        JsonBody<operations['listAssets']['responses'][200]>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.CreateAssetUploadParams>,
        NonNullable<operations['createAssetUpload']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAssetUploadHeader>,
        NonNullable<operations['createAssetUpload']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAssetUploadBody>,
        JsonBody<operations['createAssetUpload']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateAssetUploadResponse>,
        JsonBody<operations['createAssetUpload']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssetUploadParams>,
        NonNullable<operations['completeAssetUpload']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssetUploadHeader>,
        NonNullable<operations['completeAssetUpload']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssetUploadResponse>,
        JsonBody<operations['completeAssetUpload']['responses'][200]>
      >,
      true
    >,
  ];
  'getAsset path': [
    Sub<output<typeof Z.GetAssetParams>, NonNullable<operations['getAsset']['parameters']['path']>>,
    Sub<NonNullable<operations['getAsset']['parameters']['path']>, output<typeof Z.GetAssetParams>>,
    Sub<
      Equal<
        output<typeof Z.GetAssetParams>,
        NonNullable<operations['getAsset']['parameters']['path']>
      >,
      true
    >,
  ];
  'getAsset response 200': [
    Sub<output<typeof Z.GetAssetResponse>, JsonBody<operations['getAsset']['responses'][200]>>,
    Sub<JsonBody<operations['getAsset']['responses'][200]>, output<typeof Z.GetAssetResponse>>,
    Sub<
      Equal<output<typeof Z.GetAssetResponse>, JsonBody<operations['getAsset']['responses'][200]>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.DeleteAssetParams>,
        NonNullable<operations['deleteAsset']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteAssetQueryParams>,
        NonNullable<operations['deleteAsset']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteAssetHeader>,
        NonNullable<operations['deleteAsset']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DeleteAssetResponse>,
        JsonBody<operations['deleteAsset']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateAssetParams>,
        NonNullable<operations['updateAsset']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.UpdateAssetHeader>,
        NonNullable<operations['updateAsset']['parameters']['header']>
      >,
      true
    >,
  ];
  'updateAsset body': [
    Sub<output<typeof Z.UpdateAssetBody>, JsonBody<operations['updateAsset']['requestBody']>>,
    Sub<JsonBody<operations['updateAsset']['requestBody']>, output<typeof Z.UpdateAssetBody>>,
    Sub<
      Equal<output<typeof Z.UpdateAssetBody>, JsonBody<operations['updateAsset']['requestBody']>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.UpdateAssetResponse>,
        JsonBody<operations['updateAsset']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListApprovalRequestsParams>,
        NonNullable<operations['listApprovalRequests']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListApprovalRequestsQueryParams>, 'limit'>,
        NonNullable<operations['listApprovalRequests']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListApprovalRequestsResponse>,
        JsonBody<operations['listApprovalRequests']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateApprovalRequestParams>,
        NonNullable<operations['createApprovalRequest']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateApprovalRequestHeader>,
        NonNullable<operations['createApprovalRequest']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateApprovalRequestBody>,
        JsonBody<operations['createApprovalRequest']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateApprovalRequestResponse>,
        JsonBody<operations['createApprovalRequest']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetApprovalRequestParams>,
        NonNullable<operations['getApprovalRequest']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetApprovalRequestResponse>,
        JsonBody<operations['getApprovalRequest']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ApproveRequestParams>,
        NonNullable<operations['approveRequest']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ApproveRequestHeader>,
        NonNullable<operations['approveRequest']['parameters']['header']>
      >,
      true
    >,
  ];
  'approveRequest body': [
    Sub<output<typeof Z.ApproveRequestBody>, JsonBody<operations['approveRequest']['requestBody']>>,
    Sub<JsonBody<operations['approveRequest']['requestBody']>, output<typeof Z.ApproveRequestBody>>,
    Sub<
      Equal<
        output<typeof Z.ApproveRequestBody>,
        JsonBody<operations['approveRequest']['requestBody']>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.ApproveRequestResponse>,
        JsonBody<operations['approveRequest']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RejectRequestParams>,
        NonNullable<operations['rejectRequest']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RejectRequestHeader>,
        NonNullable<operations['rejectRequest']['parameters']['header']>
      >,
      true
    >,
  ];
  'rejectRequest body': [
    Sub<output<typeof Z.RejectRequestBody>, JsonBody<operations['rejectRequest']['requestBody']>>,
    Sub<JsonBody<operations['rejectRequest']['requestBody']>, output<typeof Z.RejectRequestBody>>,
    Sub<
      Equal<
        output<typeof Z.RejectRequestBody>,
        JsonBody<operations['rejectRequest']['requestBody']>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.RejectRequestResponse>,
        JsonBody<operations['rejectRequest']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RequestChangesParams>,
        NonNullable<operations['requestChanges']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RequestChangesHeader>,
        NonNullable<operations['requestChanges']['parameters']['header']>
      >,
      true
    >,
  ];
  'requestChanges body': [
    Sub<output<typeof Z.RequestChangesBody>, JsonBody<operations['requestChanges']['requestBody']>>,
    Sub<JsonBody<operations['requestChanges']['requestBody']>, output<typeof Z.RequestChangesBody>>,
    Sub<
      Equal<
        output<typeof Z.RequestChangesBody>,
        JsonBody<operations['requestChanges']['requestBody']>
      >,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.RequestChangesResponse>,
        JsonBody<operations['requestChanges']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListApprovalEventsQueryParams>, 'limit'>,
        NonNullable<operations['listApprovalEvents']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListApprovalEventsResponse>,
        JsonBody<operations['listApprovalEvents']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListExternalApprovalLinksParams>,
        NonNullable<operations['listExternalApprovalLinks']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListExternalApprovalLinksQueryParams>, 'limit'>,
        NonNullable<operations['listExternalApprovalLinks']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListExternalApprovalLinksResponse>,
        JsonBody<operations['listExternalApprovalLinks']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateExternalApprovalLinkParams>,
        NonNullable<operations['createExternalApprovalLink']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateExternalApprovalLinkHeader>,
        NonNullable<operations['createExternalApprovalLink']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateExternalApprovalLinkBody>,
        JsonBody<operations['createExternalApprovalLink']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateExternalApprovalLinkResponse>,
        JsonBody<operations['createExternalApprovalLink']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeExternalApprovalLinkParams>,
        NonNullable<operations['revokeExternalApprovalLink']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeExternalApprovalLinkHeader>,
        NonNullable<operations['revokeExternalApprovalLink']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RevokeExternalApprovalLinkResponse>,
        JsonBody<operations['revokeExternalApprovalLink']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetExternalApprovalParams>,
        NonNullable<operations['getExternalApproval']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetExternalApprovalResponse>,
        JsonBody<operations['getExternalApproval']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DecideExternalApprovalParams>,
        NonNullable<operations['decideExternalApproval']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DecideExternalApprovalBody>,
        JsonBody<operations['decideExternalApproval']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.DecideExternalApprovalResponse>,
        JsonBody<operations['decideExternalApproval']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPublishJobsParams>,
        NonNullable<operations['listPublishJobs']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListPublishJobsQueryParams>, 'limit'>,
        NonNullable<operations['listPublishJobs']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPublishJobsResponse>,
        JsonBody<operations['listPublishJobs']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePublishRequestParams>,
        NonNullable<operations['createPublishRequest']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePublishRequestHeader>,
        NonNullable<operations['createPublishRequest']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePublishRequestBody>,
        JsonBody<operations['createPublishRequest']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreatePublishRequestResponse>,
        JsonBody<operations['createPublishRequest']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetPublishJobParams>,
        NonNullable<operations['getPublishJob']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetPublishJobResponse>,
        JsonBody<operations['getPublishJob']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPublishAttemptsParams>,
        NonNullable<operations['listPublishAttempts']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListPublishAttemptsQueryParams>, 'limit'>,
        NonNullable<operations['listPublishAttempts']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPublishAttemptsResponse>,
        JsonBody<operations['listPublishAttempts']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CancelPublishJobParams>,
        NonNullable<operations['cancelPublishJob']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CancelPublishJobHeader>,
        NonNullable<operations['cancelPublishJob']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CancelPublishJobResponse>,
        JsonBody<operations['cancelPublishJob']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RetryPublishJobParams>,
        NonNullable<operations['retryPublishJob']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RetryPublishJobHeader>,
        NonNullable<operations['retryPublishJob']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.RetryPublishJobResponse>,
        JsonBody<operations['retryPublishJob']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResolveUnknownOutcomeParams>,
        NonNullable<operations['resolveUnknownOutcome']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResolveUnknownOutcomeHeader>,
        NonNullable<operations['resolveUnknownOutcome']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResolveUnknownOutcomeBody>,
        JsonBody<operations['resolveUnknownOutcome']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ResolveUnknownOutcomeResponse>,
        JsonBody<operations['resolveUnknownOutcome']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetCalendarParams>,
        NonNullable<operations['getCalendar']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.GetCalendarQueryParams>, 'limit'>,
        NonNullable<operations['getCalendar']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetCalendarResponse>,
        JsonBody<operations['getCalendar']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPublishedPostsParams>,
        NonNullable<operations['listPublishedPosts']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListPublishedPostsQueryParams>, 'limit'>,
        NonNullable<operations['listPublishedPosts']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPublishedPostsResponse>,
        JsonBody<operations['listPublishedPosts']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetPublishedPostParams>,
        NonNullable<operations['getPublishedPost']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetPublishedPostResponse>,
        JsonBody<operations['getPublishedPost']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPostMetricsParams>,
        NonNullable<operations['listPostMetrics']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListPostMetricsQueryParams>, 'limit'>,
        NonNullable<operations['listPostMetrics']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListPostMetricsResponse>,
        JsonBody<operations['listPostMetrics']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListAssistedTasksParams>,
        NonNullable<operations['listAssistedTasks']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListAssistedTasksQueryParams>, 'limit'>,
        NonNullable<operations['listAssistedTasks']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListAssistedTasksResponse>,
        JsonBody<operations['listAssistedTasks']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetAssistedTaskParams>,
        NonNullable<operations['getAssistedTask']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetAssistedTaskResponse>,
        JsonBody<operations['getAssistedTask']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetPublishKitParams>,
        NonNullable<operations['getPublishKit']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetPublishKitResponse>,
        JsonBody<operations['getPublishKit']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssistedTaskParams>,
        NonNullable<operations['completeAssistedTask']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssistedTaskHeader>,
        NonNullable<operations['completeAssistedTask']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssistedTaskBody>,
        JsonBody<operations['completeAssistedTask']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CompleteAssistedTaskResponse>,
        JsonBody<operations['completeAssistedTask']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListAuditEventsQueryParams>, 'limit'>,
        NonNullable<operations['listAuditEvents']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListAuditEventsResponse>,
        JsonBody<operations['listAuditEvents']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetAuditEventParams>,
        NonNullable<operations['getAuditEvent']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetAuditEventResponse>,
        JsonBody<operations['getAuditEvent']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ExportAuditEventsHeader>,
        NonNullable<operations['exportAuditEvents']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ExportAuditEventsBody>, 'format'>,
        JsonBody<operations['exportAuditEvents']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ExportAuditEventsResponse>,
        JsonBody<operations['exportAuditEvents']['responses'][202]>
      >,
      true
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
    Sub<
      Equal<
        DefaultsOptional<output<typeof Z.ListDataRequestsQueryParams>, 'limit'>,
        NonNullable<operations['listDataRequests']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ListDataRequestsResponse>,
        JsonBody<operations['listDataRequests']['responses'][200]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateDataRequestHeader>,
        NonNullable<operations['createDataRequest']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateDataRequestBody>,
        JsonBody<operations['createDataRequest']['requestBody']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.CreateDataRequestResponse>,
        JsonBody<operations['createDataRequest']['responses'][201]>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetDataRequestParams>,
        NonNullable<operations['getDataRequest']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.GetDataRequestResponse>,
        JsonBody<operations['getDataRequest']['responses'][200]>
      >,
      true
    >,
  ];
  'getJob path': [
    Sub<output<typeof Z.GetJobParams>, NonNullable<operations['getJob']['parameters']['path']>>,
    Sub<NonNullable<operations['getJob']['parameters']['path']>, output<typeof Z.GetJobParams>>,
    Sub<
      Equal<output<typeof Z.GetJobParams>, NonNullable<operations['getJob']['parameters']['path']>>,
      true
    >,
  ];
  'getJob header': [
    Sub<output<typeof Z.GetJobHeader>, NonNullable<operations['getJob']['parameters']['header']>>,
    Sub<NonNullable<operations['getJob']['parameters']['header']>, output<typeof Z.GetJobHeader>>,
    Sub<
      Equal<
        output<typeof Z.GetJobHeader>,
        NonNullable<operations['getJob']['parameters']['header']>
      >,
      true
    >,
  ];
  'getJob response 200': [
    Sub<output<typeof Z.GetJobResponse>, JsonBody<operations['getJob']['responses'][200]>>,
    Sub<JsonBody<operations['getJob']['responses'][200]>, output<typeof Z.GetJobResponse>>,
    Sub<
      Equal<output<typeof Z.GetJobResponse>, JsonBody<operations['getJob']['responses'][200]>>,
      true
    >,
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
    Sub<
      Equal<
        output<typeof Z.StreamEventsQueryParams>,
        NonNullable<operations['streamEvents']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.StreamEventsHeader>,
        NonNullable<operations['streamEvents']['parameters']['header']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.VerifyWebhookSubscriptionParams>,
        NonNullable<operations['verifyWebhookSubscription']['parameters']['path']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.VerifyWebhookSubscriptionQueryParams>,
        NonNullable<operations['verifyWebhookSubscription']['parameters']['query']>
      >,
      true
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
    Sub<
      Equal<
        output<typeof Z.ReceiveWebhookParams>,
        NonNullable<operations['receiveWebhook']['parameters']['path']>
      >,
      true
    >,
  ];
  'receiveWebhook body': [
    Sub<output<typeof Z.ReceiveWebhookBody>, JsonBody<operations['receiveWebhook']['requestBody']>>,
    Sub<JsonBody<operations['receiveWebhook']['requestBody']>, output<typeof Z.ReceiveWebhookBody>>,
    Sub<
      Equal<
        output<typeof Z.ReceiveWebhookBody>,
        JsonBody<operations['receiveWebhook']['requestBody']>
      >,
      true
    >,
  ];
}
