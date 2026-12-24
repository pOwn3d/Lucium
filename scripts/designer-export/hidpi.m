// Runs INSIDE the test VM only: creates a 2x (HiDPI) virtual display, mirrors the VM's screen onto it, and stays alive (the display
// disappears with the process). It does not depend on the screen of the Mac that hosts the VM. Refuses to run on a real machine.
// The CGVirtualDisplay classes are a private CoreGraphics interface (declared as Chromium's test utility does, BSD-3-Clause): it may
// change with any macOS version. Compiled on the Mac by tests-moteur-vm.sh and copied into the VM.
// Usage: vm-hidpi [width height]   in points, default 1728 1117. Prints "ready" then waits.
#import <Cocoa/Cocoa.h>
#include <sys/sysctl.h>

@interface CGVirtualDisplayMode : NSObject
- (instancetype)initWithWidth:(NSUInteger)width height:(NSUInteger)height refreshRate:(double)rate;
@end
@interface CGVirtualDisplaySettings : NSObject
@property(nonatomic) unsigned int hiDPI;
@property(nonatomic, retain) NSArray *modes;
@end
@interface CGVirtualDisplayDescriptor : NSObject
@property(nonatomic, retain) dispatch_queue_t queue;
@property(nonatomic, retain) NSString *name;
@property(nonatomic) unsigned int maxPixelsWide, maxPixelsHigh, productID, vendorID, serialNum;
@property(nonatomic) CGSize sizeInMillimeters;
@end
@interface CGVirtualDisplay : NSObject
@property(nonatomic, readonly) CGDirectDisplayID displayID;
- (instancetype)initWithDescriptor:(CGVirtualDisplayDescriptor *)descriptor;
- (BOOL)applySettings:(CGVirtualDisplaySettings *)settings;
@end

static int fail(const char *why) { fprintf(stderr, "vm-hidpi: %s\n", why); return 1; }

int main(int argc, char **argv) {
  @autoreleasepool {
    int isVirtual = 0;
    size_t size = sizeof isVirtual;
    sysctlbyname("kern.hv_vmm_present", &isVirtual, &size, NULL, 0);
    if (isVirtual != 1) return fail("not a virtual machine: nothing changed");
    unsigned width = argc > 2 ? (unsigned)atoi(argv[1]) : 1728, height = argc > 2 ? (unsigned)atoi(argv[2]) : 1117;
    CGDirectDisplayID original = CGMainDisplayID();

    CGVirtualDisplayDescriptor *descriptor = [[NSClassFromString(@"CGVirtualDisplayDescriptor") alloc] init];
    if (!descriptor) return fail("this macOS has no CGVirtualDisplay");
    descriptor.queue = dispatch_get_global_queue(QOS_CLASS_USER_INTERACTIVE, 0);
    descriptor.name = @"Lucium test 2x";
    descriptor.maxPixelsWide = width * 2;
    descriptor.maxPixelsHigh = height * 2;
    // About 254 points per inch of pixels, as a laptop's Retina screen.
    descriptor.sizeInMillimeters = CGSizeMake(width * 2 * 25.4 / 254, height * 2 * 25.4 / 254);
    descriptor.vendorID = 0x1234;
    descriptor.productID = 0x5678;
    descriptor.serialNum = 1;
    CGVirtualDisplay *virtualDisplay = [[NSClassFromString(@"CGVirtualDisplay") alloc] initWithDescriptor:descriptor];
    if (!virtualDisplay) return fail("the virtual display was refused");
    CGVirtualDisplaySettings *settings = [[NSClassFromString(@"CGVirtualDisplaySettings") alloc] init];
    settings.hiDPI = 1;
    settings.modes = @[ [[NSClassFromString(@"CGVirtualDisplayMode") alloc] initWithWidth:width height:height refreshRate:60] ];
    if (![virtualDisplay applySettings:settings]) return fail("the 2x mode was refused");
    sleep(2);

    CGDisplayConfigRef config = NULL;
    if (CGBeginDisplayConfiguration(&config) != kCGErrorSuccess) return fail("no display configuration");
    CGConfigureDisplayOrigin(config, virtualDisplay.displayID, 0, 0);
    CGConfigureDisplayMirrorOfDisplay(config, original, virtualDisplay.displayID);
    if (CGCompleteDisplayConfiguration(config, kCGConfigureForSession) != kCGErrorSuccess) return fail("mirroring was refused");
    printf("ready\n");
    fflush(stdout);
    [[NSRunLoop currentRunLoop] run];
  }
  return 0;
}
