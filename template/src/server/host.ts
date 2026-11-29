import { signedToken } from "./hosts/signed-token.ts";
import { sites } from "./hosts/sites.ts";

/**
 * A host signs visitors in and vouches for who they are. The journal keeps no
 * accounts of its own and works the same on every host.
 */
export interface Host {
  /** The verified account behind this request, or null for a guest. */
  account(request: Request): Promise<string | null>;
  /** Where a browser signs in or out before coming back to a page on this site. */
  signIn(returnTo: URL): string;
  signOut(returnTo: URL): string;
  /** A WWW-Authenticate value that tells an agent where to sign in. */
  challenge?(request: Request): string;
  /** Requests the host answers itself, such as its sign-in metadata. */
  respond?(request: Request): Response | undefined;
}

/** Settings a host reads from the deployment. Only the signed-token host needs any. */
export interface HostEnv {
  IDENTITY_ISSUER?: string;
  IDENTITY_AUDIENCE?: string;
  IDENTITY_KEYS?: string;
  IDENTITY_SIGN_IN?: string;
  IDENTITY_SIGN_OUT?: string;
  IDENTITY_HEADER?: string;
}

export type HostFactory = (env: HostEnv) => Host;

/** The hosts this skin can run on. Add one by implementing Host. */
export const hosts = { sites, signedToken } satisfies Record<
  string,
  HostFactory
>;

/** Chosen when this skin was created for __PROVIDER_NAME__. Name another host to move it. */
export const chosenHost: HostFactory = hosts.__PROVIDER_HOST__;
