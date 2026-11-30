/* =====================================================================================
   Calculator (Sottas) — migration 0001 : tables, relations, index et vues
   SQL Server 2016 ou plus récent (SQL Server 2022 visé). Base sélectionnée au préalable :
   l'API applique ce fichier seule au démarrage ; dans SSMS, utiliser plutôt
   deploy/sql/creer-base-calculator.sql (création de la base comprise).

   Conventions : tables dbo.T_<Nom>, clé primaire PK_<Nom> (int IDENTITY), clés étrangères
   FK_<Rôle><Table>, dates en UTC (datetime2), documents JSON en nvarchar(max) contrôlés par ISJSON.
   Aucune suppression en cascade : affaires et études sont archivées (ArchivedAt), jamais effacées.
   ===================================================================================== */

/* ---------- Personnes (créées à la première connexion Microsoft Entra ID) ---------- */
CREATE TABLE dbo.T_User (
    PK_User        int IDENTITY(1,1) NOT NULL,
    EntraObjectId  nvarchar(100)  NOT NULL,                 -- identifiant Entra ID (claim oid)
    TenantId       nvarchar(100)  NOT NULL,
    Email          nvarchar(320)  NOT NULL CONSTRAINT DF_T_User_Email DEFAULT (N''),
    DisplayName    nvarchar(250)  NOT NULL CONSTRAINT DF_T_User_DisplayName DEFAULT (N''),
    CreatedAt      datetime2(3)   NOT NULL CONSTRAINT DF_T_User_CreatedAt DEFAULT (SYSUTCDATETIME()),
    LastSeenAt     datetime2(3)   NOT NULL CONSTRAINT DF_T_User_LastSeenAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_User PRIMARY KEY CLUSTERED (PK_User),
    CONSTRAINT UQ_T_User_EntraObjectId UNIQUE (EntraObjectId)
);
CREATE INDEX IX_T_User_Email ON dbo.T_User (Email);

/* ---------- Réglages personnels du portail (un par personne) ---------- */
CREATE TABLE dbo.T_UserSetting (
    PK_UserSetting int IDENTITY(1,1) NOT NULL,
    FK_User        int            NOT NULL,
    Language       nvarchar(2)    NOT NULL CONSTRAINT DF_T_UserSetting_Language DEFAULT (N'fr'),
    LengthUnit     nvarchar(2)    NOT NULL CONSTRAINT DF_T_UserSetting_LengthUnit DEFAULT (N'mm'),
    ForceUnit      nvarchar(2)    NOT NULL CONSTRAINT DF_T_UserSetting_ForceUnit DEFAULT (N'kN'),
    Digits         tinyint        NOT NULL CONSTRAINT DF_T_UserSetting_Digits DEFAULT (3),
    Company        nvarchar(250)  NOT NULL CONSTRAINT DF_T_UserSetting_Company DEFAULT (N''),
    Logo           nvarchar(max)  NOT NULL CONSTRAINT DF_T_UserSetting_Logo DEFAULT (N''),   -- image en data URL (base64)
    Color          nvarchar(7)    NOT NULL CONSTRAINT DF_T_UserSetting_Color DEFAULT (N'#1f5f8b'),
    UpdatedAt      datetime2(3)   NOT NULL CONSTRAINT DF_T_UserSetting_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_UserSetting PRIMARY KEY CLUSTERED (PK_UserSetting),
    CONSTRAINT UQ_T_UserSetting_FK_User UNIQUE (FK_User),
    CONSTRAINT FK_T_UserSetting_T_User FOREIGN KEY (FK_User) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_UserSetting_Language CHECK (Language IN (N'fr', N'de', N'en', N'es')),
    CONSTRAINT CK_T_UserSetting_LengthUnit CHECK (LengthUnit IN (N'mm', N'cm', N'm')),
    CONSTRAINT CK_T_UserSetting_ForceUnit CHECK (ForceUnit IN (N'kN', N'N')),
    CONSTRAINT CK_T_UserSetting_Digits CHECK (Digits BETWEEN 2 AND 4)
);

/* ---------- Affaires ---------- */
CREATE TABLE dbo.T_Project (
    PK_Project       int IDENTITY(1,1) NOT NULL,
    Number           nvarchar(120)  NOT NULL,              -- numéro d'affaire, ponctuation conservée
    Name             nvarchar(250)  NOT NULL CONSTRAINT DF_T_Project_Name DEFAULT (N''),
    Description      nvarchar(4000) NOT NULL CONSTRAINT DF_T_Project_Description DEFAULT (N''),
    ProjectDate      date           NULL,
    Client           nvarchar(250)  NOT NULL CONSTRAINT DF_T_Project_Client DEFAULT (N''),
    Site             nvarchar(max)  NOT NULL CONSTRAINT DF_T_Project_Site DEFAULT (N'{}'),   -- JSON : adresse, altitude…
    AuthorFirstName  nvarchar(150)  NOT NULL CONSTRAINT DF_T_Project_AuthorFirstName DEFAULT (N''),
    AuthorLastName   nvarchar(150)  NOT NULL CONSTRAINT DF_T_Project_AuthorLastName DEFAULT (N''),
    Visibility       nvarchar(20)   NOT NULL CONSTRAINT DF_T_Project_Visibility DEFAULT (N'organization'),
    Revision         int            NOT NULL CONSTRAINT DF_T_Project_Revision DEFAULT (1),
    FK_CreatedByUser int            NOT NULL,
    CreatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_Project_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_Project_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    ArchivedAt       datetime2(3)   NULL,
    CONSTRAINT PK_T_Project PRIMARY KEY CLUSTERED (PK_Project),
    CONSTRAINT FK_T_Project_T_User_CreatedBy FOREIGN KEY (FK_CreatedByUser) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_Project_Visibility CHECK (Visibility IN (N'organization', N'members')),
    CONSTRAINT CK_T_Project_Site CHECK (ISJSON(Site) = 1)
);
CREATE INDEX IX_T_Project_Number ON dbo.T_Project (Number);
CREATE INDEX IX_T_Project_UpdatedAt ON dbo.T_Project (UpdatedAt DESC);

/* ---------- Membres d'une affaire (responsable, éditeur, lecteur) ---------- */
CREATE TABLE dbo.T_ProjectMember (
    PK_ProjectMember int IDENTITY(1,1) NOT NULL,
    FK_Project       int            NOT NULL,
    FK_User          int            NOT NULL,
    Role             nvarchar(20)   NOT NULL,
    CreatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_ProjectMember_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_ProjectMember PRIMARY KEY CLUSTERED (PK_ProjectMember),
    CONSTRAINT UQ_T_ProjectMember_Project_User UNIQUE (FK_Project, FK_User),
    CONSTRAINT FK_T_ProjectMember_T_Project FOREIGN KEY (FK_Project) REFERENCES dbo.T_Project (PK_Project),
    CONSTRAINT FK_T_ProjectMember_T_User FOREIGN KEY (FK_User) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_ProjectMember_Role CHECK (Role IN (N'owner', N'editor', N'viewer'))
);
CREATE INDEX IX_T_ProjectMember_FK_User ON dbo.T_ProjectMember (FK_User);

/* ---------- Études : une saisie d'outil (charges, façade, poutre) et ses résultats ---------- */
CREATE TABLE dbo.T_Study (
    PK_Study         int IDENTITY(1,1) NOT NULL,
    FK_Project       int            NOT NULL,
    Tool             nvarchar(20)   NOT NULL,
    Name             nvarchar(200)  NOT NULL CONSTRAINT DF_T_Study_Name DEFAULT (N''),
    Input            nvarchar(max)  NOT NULL,                -- JSON : saisie de l'outil (legacy-storage@1)
    InputVersion     int            NOT NULL CONSTRAINT DF_T_Study_InputVersion DEFAULT (1),
    Outputs          nvarchar(max)  NULL,                    -- JSON : résultats recalculés par le serveur
    EngineVersion    nvarchar(200)  NULL,
    ComputedAt       datetime2(3)   NULL,
    Status           nvarchar(20)   NOT NULL CONSTRAINT DF_T_Study_Status DEFAULT (N'draft'),
    Review           nvarchar(20)   NOT NULL CONSTRAINT DF_T_Study_Review DEFAULT (N'none'),  -- to_review après une mise à jour automatique
    Revision         int            NOT NULL CONSTRAINT DF_T_Study_Revision DEFAULT (1),
    FK_CreatedByUser int            NOT NULL,
    FK_UpdatedByUser int            NULL,
    CreatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_Study_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_Study_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    ArchivedAt       datetime2(3)   NULL,
    CONSTRAINT PK_T_Study PRIMARY KEY CLUSTERED (PK_Study),
    CONSTRAINT FK_T_Study_T_Project FOREIGN KEY (FK_Project) REFERENCES dbo.T_Project (PK_Project),
    CONSTRAINT FK_T_Study_T_User_CreatedBy FOREIGN KEY (FK_CreatedByUser) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT FK_T_Study_T_User_UpdatedBy FOREIGN KEY (FK_UpdatedByUser) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_Study_Tool CHECK (Tool IN (N'charges', N'facade', N'poutre')),
    CONSTRAINT CK_T_Study_Status CHECK (Status IN (N'draft', N'ok', N'invalid', N'error')),
    CONSTRAINT CK_T_Study_Review CHECK (Review IN (N'none', N'to_review')),
    CONSTRAINT CK_T_Study_Input CHECK (ISJSON(Input) = 1),
    CONSTRAINT CK_T_Study_Outputs CHECK (Outputs IS NULL OR ISJSON(Outputs) = 1)
);
CREATE INDEX IX_T_Study_FK_Project ON dbo.T_Study (FK_Project);

/* ---------- Historique : chaque révision enregistrée d'une étude ---------- */
CREATE TABLE dbo.T_StudyRevision (
    PK_StudyRevision int IDENTITY(1,1) NOT NULL,
    FK_Study         int            NOT NULL,
    Revision         int            NOT NULL,
    Input            nvarchar(max)  NOT NULL,
    Outputs          nvarchar(max)  NULL,
    EngineVersion    nvarchar(200)  NULL,
    AuthorKind       nvarchar(20)   NOT NULL,                -- user | automation | import
    FK_CreatedByUser int            NULL,
    Note             nvarchar(1000) NOT NULL CONSTRAINT DF_T_StudyRevision_Note DEFAULT (N''),
    CreatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_StudyRevision_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_StudyRevision PRIMARY KEY CLUSTERED (PK_StudyRevision),
    CONSTRAINT UQ_T_StudyRevision_Study_Revision UNIQUE (FK_Study, Revision),
    CONSTRAINT FK_T_StudyRevision_T_Study FOREIGN KEY (FK_Study) REFERENCES dbo.T_Study (PK_Study),
    CONSTRAINT FK_T_StudyRevision_T_User_CreatedBy FOREIGN KEY (FK_CreatedByUser) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_StudyRevision_AuthorKind CHECK (AuthorKind IN (N'user', N'automation', N'import')),
    CONSTRAINT CK_T_StudyRevision_Input CHECK (ISJSON(Input) = 1),
    CONSTRAINT CK_T_StudyRevision_Outputs CHECK (Outputs IS NULL OR ISJSON(Outputs) = 1)
);

/* ---------- Liens entre études : une valeur d'une étude alimente une autre ---------- */
CREATE TABLE dbo.T_StudyLink (
    PK_StudyLink          int IDENTITY(1,1) NOT NULL,
    FK_Project            int            NOT NULL,
    Type                  nvarchar(100)  NOT NULL,           -- ex. charges.wind->facade.wind
    FK_SourceStudy        int            NOT NULL,
    FK_TargetStudy        int            NOT NULL,
    Params                nvarchar(max)  NOT NULL CONSTRAINT DF_T_StudyLink_Params DEFAULT (N'{}'),
    Mode                  nvarchar(20)   NOT NULL CONSTRAINT DF_T_StudyLink_Mode DEFAULT (N'auto'),
    State                 nvarchar(20)   NOT NULL CONSTRAINT DF_T_StudyLink_State DEFAULT (N'stale'),
    AppliedSourceRevision int            NULL,
    AppliedAt             datetime2(3)   NULL,
    LastError             nvarchar(4000) NULL,
    FK_CreatedByUser      int            NOT NULL,
    CreatedAt             datetime2(3)   NOT NULL CONSTRAINT DF_T_StudyLink_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_StudyLink PRIMARY KEY CLUSTERED (PK_StudyLink),
    CONSTRAINT UQ_T_StudyLink_Source_Target_Type UNIQUE (FK_SourceStudy, FK_TargetStudy, Type),
    CONSTRAINT FK_T_StudyLink_T_Project FOREIGN KEY (FK_Project) REFERENCES dbo.T_Project (PK_Project),
    CONSTRAINT FK_T_StudyLink_T_Study_Source FOREIGN KEY (FK_SourceStudy) REFERENCES dbo.T_Study (PK_Study),
    CONSTRAINT FK_T_StudyLink_T_Study_Target FOREIGN KEY (FK_TargetStudy) REFERENCES dbo.T_Study (PK_Study),
    CONSTRAINT FK_T_StudyLink_T_User_CreatedBy FOREIGN KEY (FK_CreatedByUser) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_StudyLink_Mode CHECK (Mode IN (N'auto', N'manual')),
    CONSTRAINT CK_T_StudyLink_State CHECK (State IN (N'synced', N'stale', N'error')),
    CONSTRAINT CK_T_StudyLink_Params CHECK (ISJSON(Params) = 1),
    CONSTRAINT CK_T_StudyLink_NotSelf CHECK (FK_SourceStudy <> FK_TargetStudy)
);
CREATE INDEX IX_T_StudyLink_FK_Project ON dbo.T_StudyLink (FK_Project);
CREATE INDEX IX_T_StudyLink_FK_TargetStudy ON dbo.T_StudyLink (FK_TargetStudy);

/* ---------- Journal : qui (personne ou application) a fait quoi, sur quel objet ---------- */
CREATE TABLE dbo.T_AuditEvent (
    PK_AuditEvent bigint IDENTITY(1,1) NOT NULL,
    At            datetime2(3)   NOT NULL CONSTRAINT DF_T_AuditEvent_At DEFAULT (SYSUTCDATETIME()),
    FK_ActorUser  int            NULL,
    ActorAppId    nvarchar(100)  NULL,
    Action        nvarchar(100)  NOT NULL,
    EntityType    nvarchar(50)   NOT NULL,
    EntityId      nvarchar(100)  NOT NULL,
    Details       nvarchar(max)  NOT NULL CONSTRAINT DF_T_AuditEvent_Details DEFAULT (N'{}'),
    CONSTRAINT PK_T_AuditEvent PRIMARY KEY CLUSTERED (PK_AuditEvent),
    CONSTRAINT FK_T_AuditEvent_T_User FOREIGN KEY (FK_ActorUser) REFERENCES dbo.T_User (PK_User),
    CONSTRAINT CK_T_AuditEvent_Details CHECK (ISJSON(Details) = 1)
);
CREATE INDEX IX_T_AuditEvent_Entity ON dbo.T_AuditEvent (EntityType, EntityId);

/* ---------- Versions du schéma appliquées (lu par l'API avant chaque migration) ---------- */
CREATE TABLE dbo.T_SchemaVersion (
    PK_SchemaVersion int IDENTITY(1,1) NOT NULL,
    Name             nvarchar(200)  NOT NULL,
    AppliedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_SchemaVersion_AppliedAt DEFAULT (SYSUTCDATETIME()),
    AppliedBy        nvarchar(128)  NOT NULL CONSTRAINT DF_T_SchemaVersion_AppliedBy DEFAULT (SUSER_SNAME()),
    CONSTRAINT PK_T_SchemaVersion PRIMARY KEY CLUSTERED (PK_SchemaVersion),
    CONSTRAINT UQ_T_SchemaVersion_Name UNIQUE (Name)
);
GO

/* ---------- Vues de lecture (SSMS, rapports) ---------- */
CREATE VIEW dbo.V_ProjectOverview AS
SELECT p.PK_Project, p.Number, p.Name, p.Client, p.ProjectDate, p.Visibility,
       (SELECT COUNT(*) FROM dbo.T_Study s WHERE s.FK_Project = p.PK_Project AND s.ArchivedAt IS NULL) AS StudyCount,
       (SELECT COUNT(*) FROM dbo.T_StudyLink l WHERE l.FK_Project = p.PK_Project) AS LinkCount,
       u.DisplayName AS CreatedBy, p.CreatedAt, p.UpdatedAt, p.ArchivedAt
FROM dbo.T_Project p
JOIN dbo.T_User u ON u.PK_User = p.FK_CreatedByUser;
GO

CREATE VIEW dbo.V_StudyOverview AS
SELECT s.PK_Study, s.FK_Project, p.Number AS ProjectNumber, p.Name AS ProjectName,
       s.Tool, s.Name, s.Status, s.Review, s.Revision, s.EngineVersion, s.ComputedAt,
       uc.DisplayName AS CreatedBy, uu.DisplayName AS UpdatedBy, s.CreatedAt, s.UpdatedAt, s.ArchivedAt
FROM dbo.T_Study s
JOIN dbo.T_Project p ON p.PK_Project = s.FK_Project
JOIN dbo.T_User uc ON uc.PK_User = s.FK_CreatedByUser
LEFT JOIN dbo.T_User uu ON uu.PK_User = s.FK_UpdatedByUser;
GO

CREATE VIEW dbo.V_StudyLinkOverview AS
SELECT l.PK_StudyLink, l.FK_Project, p.Number AS ProjectNumber, l.Type, l.Mode, l.State,
       l.FK_SourceStudy, src.Tool AS SourceTool, src.Name AS SourceName, src.Revision AS SourceRevision,
       l.FK_TargetStudy, tgt.Tool AS TargetTool, tgt.Name AS TargetName, tgt.Review AS TargetReview,
       l.AppliedSourceRevision,
       CAST(CASE WHEN l.AppliedSourceRevision = src.Revision THEN 1 ELSE 0 END AS bit) AS IsUpToDate,
       l.AppliedAt, l.LastError, l.CreatedAt
FROM dbo.T_StudyLink l
JOIN dbo.T_Project p ON p.PK_Project = l.FK_Project
JOIN dbo.T_Study src ON src.PK_Study = l.FK_SourceStudy
JOIN dbo.T_Study tgt ON tgt.PK_Study = l.FK_TargetStudy;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.T_SchemaVersion WHERE Name = N'0001_creation')
    INSERT INTO dbo.T_SchemaVersion (Name) VALUES (N'0001_creation');
