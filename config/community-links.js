// Shared between Expo config, the app, and the domain association generator.
const productionProject = 'vpkbabjvjkiyvowdboul';
const stagingApplicationId = 'com.kodycountryman.zealplus.communitystaging';
const invitePath = '/community';

function stagingInviteHost(origin, project, databaseUrl) {
  if (
    !project ||
    !/^[a-z0-9]{20}$/.test(project) ||
    project === productionProject ||
    databaseUrl?.replace(/\/$/, '') !== `https://${project}.supabase.co` ||
    !origin ||
    !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(origin)
  )
    return null;
  return new URL(origin).hostname;
}

module.exports = { stagingApplicationId, invitePath, stagingInviteHost };
