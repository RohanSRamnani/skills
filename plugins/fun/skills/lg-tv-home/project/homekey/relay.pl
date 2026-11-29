#!/usr/bin/perl
# Usage: perl relay.pl SRC:DST [SRC:DST ...]   e.g. event1:event10 event2:event3
# Grabs each SRC input device exclusively so webOS never sees its Home key, prints
# "HOME <src>" when Home is pressed, "KEY <src> <code>" for every other key press,
# and writes every other event to DST unchanged.
# If anything fails we exit, which releases the grabs and gives the remote back to webOS.
use strict;
use warnings;

my $EVIOCGRAB = 0x40044590;   # _IOW('E', 0x90, int)
my $EV_SIZE   = 16;           # struct input_event on this TV's 32-bit userland
my %HOME      = map { $_ => 1 } (773, 125, 102, 172);  # 773 = LG IR remote Home, 125 = network remote Home

$| = 1;
my (%src, %dst);
for my $pair (@ARGV) {
    my ($s, $d) = split /:/, $pair;
    open(my $in,  '+<', "/dev/input/$s") or die "open $s: $!\n";
    open(my $out, '+<', "/dev/input/$d") or die "open $d: $!\n";
    my $on = pack('i', 1);
    ioctl($in, $EVIOCGRAB, $on) or die "grab $s: $!\n";
    $src{fileno $in} = [$s, $in];
    $dst{fileno $in} = $out;
}
die "nothing to relay\n" unless %src;
print "READY ", join(' ', @ARGV), "\n";

while (1) {
    my $r = '';
    vec($r, $_, 1) = 1 for keys %src;
    select(my $ready = $r, undef, undef, undef) > 0 or next;
    for my $fd (keys %src) {
        next unless vec($ready, $fd, 1);
        my ($name, $in) = @{ $src{$fd} };
        my $n = sysread($in, my $buf, $EV_SIZE * 64);
        die "read $name: $!\n" unless $n;
        for (my $o = 0; $o + $EV_SIZE <= $n; $o += $EV_SIZE) {
            my $ev = substr($buf, $o, $EV_SIZE);
            my (undef, undef, $type, $code, $value) = unpack('l l S S l', $ev);
            if ($type == 1 && $HOME{$code}) {
                print "HOME $name\n" if $value == 1;
                next;   # swallow press, repeat and release
            }
            print "KEY $name $code\n" if $type == 1 && $value == 1;
            syswrite($dst{$fd}, $ev) == $EV_SIZE or die "write for $name: $!\n";
        }
    }
}
