# Auth Testing Playbook (Emergent Google OAuth)

## Create Test User & Session
```
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test Operator',
  picture: 'https://via.placeholder.com/150',
  challenge_start_date: new Date().toISOString().slice(0,10),
  created_at: new Date().toISOString()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000).toISOString(),
  created_at: new Date().toISOString()
});
print('SESSION_TOKEN=' + sessionToken);
print('USER_ID=' + userId);
"
```

## Test Backend API
```
curl -X GET "$APP/api/auth/me" -H "Authorization: Bearer $SESSION_TOKEN"
curl -X GET "$APP/api/day/today" -H "Authorization: Bearer $SESSION_TOKEN"
curl -X POST "$APP/api/day/commit" -H "Content-Type: application/json" -H "Authorization: Bearer $SESSION_TOKEN" -d '{"tasks":[{"text":"Write the hard doc","energy":"HIGH"},{"text":"Review PR","energy":"MED"},{"text":"Inbox zero","energy":"LOW"}]}'
curl -X POST "$APP/api/ai/prime" -H "Content-Type: application/json" -H "Authorization: Bearer $SESSION_TOKEN" -d '{"task_text":"Write the hard doc"}'
curl -X GET "$APP/api/history" -H "Authorization: Bearer $SESSION_TOKEN"
```

## Browser Cookie
```
await page.context.add_cookies([{
  "name": "session_token",
  "value": SESSION_TOKEN,
  "domain": "<host>",
  "path": "/",
  "httpOnly": true,
  "secure": true,
  "sameSite": "None"
}]);
```

## Clean
```
mongosh --eval "use('test_database'); db.users.deleteMany({email:/test\.user\./}); db.user_sessions.deleteMany({session_token:/test_session/});"
```
