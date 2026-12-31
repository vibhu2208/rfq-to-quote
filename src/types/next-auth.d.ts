import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id?: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      dbTarget?: "main" | "demo";
      organisationId?: string;
      roleCodes?: string[];
      permissions?: string[];
      accessVersion?: number;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    dbTarget?: "main" | "demo";
    organisationId?: string;
    roleCodes?: string[];
    permissions?: string[];
    accessVersion?: number;
    claimsLoadedAt?: number;
  }
}
