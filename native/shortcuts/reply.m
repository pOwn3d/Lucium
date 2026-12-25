// The way the main process of Lucium answers an action of Shortcuts: a Node-API addon that writes a short text on a pasteboard of its own,
// named after the random number of the request. Loaded by src/main/shell/shortcuts-wiring.ts from Contents/Resources/shortcuts-reply.node.
// A named pasteboard stays in the session of this Mac: only the general one is carried to other devices.
//
//   write(name, text) -> boolean
//   release(name) -> undefined
//
// Only a name that starts with `app.lucium.browser.shortcuts.` is taken: never the general pasteboard, nor one of another application.

#import <AppKit/AppKit.h>
#include <node_api.h>

#define PREFIX @"app.lucium.browser.shortcuts."
#define TEXT_MAX (8 * 1024 * 1024)

static napi_value refuse(napi_env env, const char *message) {
  napi_throw_type_error(env, NULL, message);
  return NULL;
}

// A string argument of at most TEXT_MAX bytes, or nil.
static NSString *text(napi_env env, napi_value value) {
  size_t length = 0;
  if (napi_get_value_string_utf8(env, value, NULL, 0, &length) != napi_ok || length > TEXT_MAX) return nil;
  char *bytes = malloc(length + 1);
  if (bytes == NULL) return nil;
  NSString *string = nil;
  if (napi_get_value_string_utf8(env, value, bytes, length + 1, &length) == napi_ok)
    string = [[NSString alloc] initWithBytes:bytes length:length encoding:NSUTF8StringEncoding];
  free(bytes);
  return string;
}

static NSPasteboard *board(NSString *name) {
  if (![name hasPrefix:PREFIX] || name.length > 100) return nil;
  return [NSPasteboard pasteboardWithName:name];
}

static napi_value writeReply(napi_env env, napi_callback_info info) {
  size_t count = 2;
  napi_value args[2];
  if (napi_get_cb_info(env, info, &count, args, NULL, NULL) != napi_ok || count != 2) return refuse(env, "write(name, text)");
  @autoreleasepool {
    NSString *name = text(env, args[0]);
    NSString *body = text(env, args[1]);
    NSPasteboard *pasteboard = name == nil ? nil : board(name);
    if (pasteboard == nil || body == nil) return refuse(env, "write(name, text)");
    [pasteboard clearContents];
    napi_value result;
    napi_get_boolean(env, [pasteboard setString:body forType:NSPasteboardTypeString], &result);
    return result;
  }
}

static napi_value release(napi_env env, napi_callback_info info) {
  size_t count = 1;
  napi_value args[1];
  if (napi_get_cb_info(env, info, &count, args, NULL, NULL) != napi_ok || count != 1) return refuse(env, "release(name)");
  @autoreleasepool {
    NSString *name = text(env, args[0]);
    NSPasteboard *pasteboard = name == nil ? nil : board(name);
    if (pasteboard == nil) return refuse(env, "release(name)");
    [pasteboard releaseGlobally];
    return NULL;
  }
}

NAPI_MODULE_INIT() {
  napi_property_descriptor properties[] = {
    {"write", NULL, writeReply, NULL, NULL, NULL, napi_default, NULL},
    {"release", NULL, release, NULL, NULL, NULL, napi_default, NULL},
  };
  if (napi_define_properties(env, exports, sizeof(properties) / sizeof(properties[0]), properties) != napi_ok) return NULL;
  return exports;
}
