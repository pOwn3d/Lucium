// The way the main process of Lucium writes into the index of Spotlight (CoreSpotlight): a Node-API addon, loaded by src/main/shell/spotlight.ts
// from Contents/Resources/spotlight.node (outside app.asar). It runs in the process of the application, so the index is under Lucium's
// identifier and a click on a result comes back to it (`app.on('continue-activity')`).
//
// What it exposes:
//   available() -> boolean                 whether the system keeps an index this process may write to
//   put(domain, json) -> Promise<void>     json: [{id, title, host}]; an id already there is replaced
//   remove(json) -> Promise<void>          json: [id]
//   clear(domain) -> Promise<void>         every item of the domain
//
// Only a title, the name of a site and an identifier are written: no address, no content URL, no picture (src/shared/spotlight.ts decides which pages).

#import <CoreSpotlight/CoreSpotlight.h>
#import <Foundation/Foundation.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#include <node_api.h>

// The longest JSON read: some thousands of items weigh far less.
#define JSON_MAX (8 * 1024 * 1024)

typedef struct {
  napi_deferred deferred;
  napi_threadsafe_function done;
  char *error;
} Request;

static void settle(napi_env env, napi_value callback, void *context, void *data) {
  (void)callback;
  (void)context;
  Request *request = data;
  if (env != NULL) {
    napi_value value;
    if (request->error != NULL) {
      napi_value message;
      napi_create_string_utf8(env, request->error, NAPI_AUTO_LENGTH, &message);
      napi_create_error(env, NULL, message, &value);
      napi_reject_deferred(env, request->deferred, value);
    } else {
      napi_get_undefined(env, &value);
      napi_resolve_deferred(env, request->deferred, value);
    }
  }
  free(request->error);
  free(request);
}

static napi_value refuse(napi_env env, const char *message) {
  napi_throw_type_error(env, NULL, message);
  return NULL;
}

// A string argument of at most JSON_MAX bytes, or nil.
static NSString *text(napi_env env, napi_value value) {
  size_t length = 0;
  if (napi_get_value_string_utf8(env, value, NULL, 0, &length) != napi_ok || length > JSON_MAX) return nil;
  char *bytes = malloc(length + 1);
  if (bytes == NULL) return nil;
  NSString *string = nil;
  if (napi_get_value_string_utf8(env, value, bytes, length + 1, &length) == napi_ok)
    string = [[NSString alloc] initWithBytes:bytes length:length encoding:NSUTF8StringEncoding];
  free(bytes);
  return string;
}

static NSArray *list(NSString *json) {
  NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
  if (data == nil) return nil;
  id parsed = [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
  return [parsed isKindOfClass:[NSArray class]] ? parsed : nil;
}

// The promise of one operation, and the block that settles it from whatever queue CoreSpotlight answers on.
static napi_value promise(napi_env env, void (^start)(void (^completion)(NSError *))) {
  Request *request = calloc(1, sizeof(Request));
  if (request == NULL) return refuse(env, "out of memory");
  napi_value result;
  napi_value name;
  napi_create_string_utf8(env, "lucium-spotlight", NAPI_AUTO_LENGTH, &name);
  if (napi_create_promise(env, &request->deferred, &result) != napi_ok ||
      napi_create_threadsafe_function(env, NULL, NULL, name, 0, 1, NULL, NULL, NULL, settle, &request->done) != napi_ok) {
    free(request);
    return refuse(env, "cannot make the promise");
  }
  start(^(NSError *error) {
    // The domain and the code only: a description may quote what was written.
    if (error != nil) request->error = strdup([[NSString stringWithFormat:@"%@ %ld", error.domain, (long)error.code] UTF8String]);
    napi_threadsafe_function done = request->done;
    if (napi_call_threadsafe_function(done, request, napi_tsfn_nonblocking) != napi_ok) {
      free(request->error);
      free(request);
    }
    napi_release_threadsafe_function(done, napi_tsfn_release);
  });
  return result;
}

static napi_value available(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value result;
  napi_get_boolean(env, [CSSearchableIndex isIndexingAvailable], &result);
  return result;
}

static napi_value put(napi_env env, napi_callback_info info) {
  size_t count = 2;
  napi_value args[2];
  if (napi_get_cb_info(env, info, &count, args, NULL, NULL) != napi_ok || count != 2) return refuse(env, "put(domain, json)");
  @autoreleasepool {
    NSString *domain = text(env, args[0]);
    NSArray *entries = list(text(env, args[1]));
    if (domain.length == 0 || entries == nil) return refuse(env, "put(domain, json)");
    NSMutableArray<CSSearchableItem *> *items = [NSMutableArray arrayWithCapacity:entries.count];
    for (id entry in entries) {
      if (![entry isKindOfClass:[NSDictionary class]]) return refuse(env, "an item is {id, title, host}");
      NSString *identifier = entry[@"id"];
      NSString *title = entry[@"title"];
      NSString *host = entry[@"host"];
      if (![identifier isKindOfClass:[NSString class]] || ![title isKindOfClass:[NSString class]] || ![host isKindOfClass:[NSString class]])
        return refuse(env, "an item is {id, title, host}");
      CSSearchableItemAttributeSet *attributes = [[CSSearchableItemAttributeSet alloc] initWithContentType:UTTypeURL];
      attributes.title = title;
      attributes.displayName = title;
      attributes.contentDescription = host;
      CSSearchableItem *item = [[CSSearchableItem alloc] initWithUniqueIdentifier:identifier domainIdentifier:domain attributeSet:attributes];
      // The system drops an item after one month by default: Lucium takes its own out, and may stay closed longer than that.
      item.expirationDate = [NSDate distantFuture];
      [items addObject:item];
    }
    return promise(env, ^(void (^completion)(NSError *)) {
      [[CSSearchableIndex defaultSearchableIndex] indexSearchableItems:items completionHandler:completion];
    });
  }
}

static napi_value removeItems(napi_env env, napi_callback_info info) {
  size_t count = 1;
  napi_value args[1];
  if (napi_get_cb_info(env, info, &count, args, NULL, NULL) != napi_ok || count != 1) return refuse(env, "remove(json)");
  @autoreleasepool {
    NSArray *identifiers = list(text(env, args[0]));
    if (identifiers == nil) return refuse(env, "remove(json)");
    for (id identifier in identifiers)
      if (![identifier isKindOfClass:[NSString class]]) return refuse(env, "remove(json)");
    return promise(env, ^(void (^completion)(NSError *)) {
      [[CSSearchableIndex defaultSearchableIndex] deleteSearchableItemsWithIdentifiers:identifiers completionHandler:completion];
    });
  }
}

static napi_value clear(napi_env env, napi_callback_info info) {
  size_t count = 1;
  napi_value args[1];
  if (napi_get_cb_info(env, info, &count, args, NULL, NULL) != napi_ok || count != 1) return refuse(env, "clear(domain)");
  @autoreleasepool {
    NSString *domain = text(env, args[0]);
    if (domain.length == 0) return refuse(env, "clear(domain)");
    return promise(env, ^(void (^completion)(NSError *)) {
      [[CSSearchableIndex defaultSearchableIndex] deleteSearchableItemsWithDomainIdentifiers:@[ domain ] completionHandler:completion];
    });
  }
}

NAPI_MODULE_INIT() {
  napi_property_descriptor properties[] = {
    {"available", NULL, available, NULL, NULL, NULL, napi_default, NULL},
    {"put", NULL, put, NULL, NULL, NULL, napi_default, NULL},
    {"remove", NULL, removeItems, NULL, NULL, NULL, napi_default, NULL},
    {"clear", NULL, clear, NULL, NULL, NULL, napi_default, NULL},
  };
  if (napi_define_properties(env, exports, sizeof(properties) / sizeof(properties[0]), properties) != napi_ok) return NULL;
  return exports;
}
