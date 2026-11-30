// This public fixture key is used only by the isolated E2E servers.
export const internalApiKey = 'e'.repeat(64);

export const internalApiHeaders = {
    'X-Internal-Api-Key': internalApiKey,
};
