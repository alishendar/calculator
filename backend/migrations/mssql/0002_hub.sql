/* =====================================================================================
   Calculator (Sottas) — migration 0002 : espace de travail du site (sottas-statique)
   La base est la référence ; le navigateur n'en garde qu'une copie de travail (frontend/hub-sync.js).

   - T_Project reçoit le projet de l'accueil tel quel (HubData, JSON) et son identifiant (HubId).
     Number, Name et ArchivedAt sont recopiés depuis HubData pour SSMS et les rapports.
     Suppression = DeletedAt (jamais d'effacement) ; HubId est alors libéré (suffixe #supprime#).
   - T_ProjectMember : owner, editor, viewer (lecteur) — inchangé.
   - T_User : une personne peut exister avant sa première connexion Microsoft (partage par e-mail) ;
     son EntraObjectId vaut alors « email:<adresse> » et sera remplacé par l'identifiant Entra.
   - T_ProjectData : données des outils liées à un projet (une clé du navigateur = une ligne).
   - T_UserData    : réglages et données personnelles (une clé du navigateur = une ligne).
   Les clés gardent la casse (collation binaire) : « Poutre » et « poutre » sont deux clés.
   ===================================================================================== */

ALTER TABLE dbo.T_Project ADD
    HubId            nvarchar(200) COLLATE Latin1_General_100_BIN2 NULL,
    HubData          nvarchar(max) NULL,
    FK_UpdatedByUser int           NULL,
    DeletedAt        datetime2(3)  NULL;
GO

ALTER TABLE dbo.T_Project ADD
    CONSTRAINT CK_T_Project_HubData CHECK (HubData IS NULL OR ISJSON(HubData) = 1),
    CONSTRAINT FK_T_Project_T_User_UpdatedBy FOREIGN KEY (FK_UpdatedByUser) REFERENCES dbo.T_User (PK_User);
CREATE UNIQUE INDEX UX_T_Project_HubId ON dbo.T_Project (HubId) WHERE HubId IS NOT NULL;
GO

CREATE TABLE dbo.T_ProjectData (
    PK_ProjectData   int IDENTITY(1,1) NOT NULL,
    FK_Project       int            NOT NULL,
    DataKey          nvarchar(300)  COLLATE Latin1_General_100_BIN2 NOT NULL,
    Value            nvarchar(max)  NOT NULL,
    Revision         int            NOT NULL CONSTRAINT DF_T_ProjectData_Revision DEFAULT (1),
    FK_UpdatedByUser int            NOT NULL,
    UpdatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_ProjectData_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_ProjectData PRIMARY KEY CLUSTERED (PK_ProjectData),
    CONSTRAINT UQ_T_ProjectData_Project_Key UNIQUE (FK_Project, DataKey),
    CONSTRAINT FK_T_ProjectData_T_Project FOREIGN KEY (FK_Project) REFERENCES dbo.T_Project (PK_Project),
    CONSTRAINT FK_T_ProjectData_T_User FOREIGN KEY (FK_UpdatedByUser) REFERENCES dbo.T_User (PK_User)
);

CREATE TABLE dbo.T_UserData (
    PK_UserData      int IDENTITY(1,1) NOT NULL,
    FK_User          int            NOT NULL,
    DataKey          nvarchar(300)  COLLATE Latin1_General_100_BIN2 NOT NULL,
    Value            nvarchar(max)  NOT NULL,
    Revision         int            NOT NULL CONSTRAINT DF_T_UserData_Revision DEFAULT (1),
    UpdatedAt        datetime2(3)   NOT NULL CONSTRAINT DF_T_UserData_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_T_UserData PRIMARY KEY CLUSTERED (PK_UserData),
    CONSTRAINT UQ_T_UserData_User_Key UNIQUE (FK_User, DataKey),
    CONSTRAINT FK_T_UserData_T_User FOREIGN KEY (FK_User) REFERENCES dbo.T_User (PK_User)
);
GO

/* ---------- Vue de lecture : projets du site, propriétaire et membres ---------- */
CREATE VIEW dbo.V_HubProject AS
SELECT p.PK_Project, p.HubId, p.Number, p.Name, o.Email AS Owner, o.DisplayName AS OwnerName,
       (SELECT COUNT(*) FROM dbo.T_ProjectMember m WHERE m.FK_Project = p.PK_Project AND m.Role <> N'owner') AS MemberCount,
       (SELECT COUNT(*) FROM dbo.T_ProjectData d WHERE d.FK_Project = p.PK_Project) AS DataCount,
       p.Revision, u.Email AS UpdatedBy, p.CreatedAt, p.UpdatedAt, p.ArchivedAt, p.DeletedAt
FROM dbo.T_Project p
JOIN dbo.T_User o ON o.PK_User = p.FK_CreatedByUser
LEFT JOIN dbo.T_User u ON u.PK_User = p.FK_UpdatedByUser
WHERE p.HubData IS NOT NULL;
GO
