import {
  activateSoftware,
  getSystemId,
  getInstallationId,
  getLicenseInfo,
  softwareFetch,
} from "~/utils/softwareSecurity";

// Everyone gets the full app unless the admin restricts the phone
const FREE_ACCESS_MODE = true;

const LICENSE_FLAG = "software-activated";
const licensed = ref(
  import.meta.client && localStorage.getItem(LICENSE_FLAG) === "1",
);
let initializationPromise: Promise<void> | null = null;

function setLicensed(value: boolean) {
  licensed.value = value;
  if (import.meta.client) localStorage.setItem(LICENSE_FLAG, value ? "1" : "0");
}

// Saved by useAppLock, so this also works offline
function isRestricted(): boolean {
  if (!import.meta.client) return false;
  try {
    return !!JSON.parse(localStorage.getItem("app-access") || "null")?.restricted;
  } catch {
    return false;
  }
}

// TRUE only when a token was really activated on this device
export function hasLicense(): boolean {
  return licensed.value;
}

// TRUE when the user may use the full app
export function isSoftwareActivated(): boolean {
  return licensed.value || (FREE_ACCESS_MODE && !isRestricted());
}

export const useSoftwareSecurity = () => {
  const systemId = useState<string | null>("software-system-id", () => null);
  const installationId = useState<string | null>("software-installation-id", () => null);
  const license = useState<any>("software-license", () => null);
  const activated = computed(() => Boolean(installationId.value));

  async function initialize() {
    if (!initializationPromise) {
      initializationPromise = (async () => {
        installationId.value = await getInstallationId();
        license.value = await getLicenseInfo();
        setLicensed(Boolean(installationId.value));

        if (installationId.value) {
          systemId.value = await getSystemId();
        }
      })().catch((error) => {
        initializationPromise = null;
        throw error;
      });
    }

    await initializationPromise;

    return {
      systemId: systemId.value,
      installationId: installationId.value,
      license: license.value,
    };
  }

  async function activate(token: string) {
    const data = await activateSoftware(token);

    installationId.value = data?.installationId || null;
    setLicensed(Boolean(installationId.value));
    license.value = data?.license || null;
    systemId.value = await getSystemId();

    return data;
  }

  async function api<T = any>(path: string, options: any = {}) {
    return await softwareFetch<T>(path, options);
  }

  return { systemId, installationId, license, activated, initialize, activate, api };
};