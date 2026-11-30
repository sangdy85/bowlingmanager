export const IOS_BUNDLE_ID = "kr.co.bowlingmanager.app";

const TEAM_ID_PATTERN = /^[A-Z0-9]{10}$/;

/**
 * Builds the apple-app-site-association document for the iOS app.
 * Returns null when APPLE_TEAM_ID is missing or malformed, so the route
 * answers 404 instead of publishing an association iOS would reject.
 */
export function appleAppSiteAssociation(teamId: string | undefined) {
    const normalized = teamId?.trim().toUpperCase() ?? "";
    if (!TEAM_ID_PATTERN.test(normalized)) return null;
    const appId = `${normalized}.${IOS_BUNDLE_ID}`;
    return {
        applinks: {
            details: [
                {
                    appIDs: [appId],
                    components: [{ "/": "/invite/team/*", comment: "Team invite links" }],
                },
            ],
        },
        webcredentials: { apps: [appId] },
    };
}
